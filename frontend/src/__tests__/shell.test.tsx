import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, renderHook, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import BottomBar from '../components/BottomBar'
import ProfileMenu from '../components/ProfileMenu'
import BucketSwitcher from '../components/BucketSwitcher'
import Layout from '../components/Layout'
import { ThemeProvider } from '../state/theme'
import { useBucketScope } from '../state/bucketScope'
import { usePageChrome } from '../state/pageChrome'
import { bucketsApi } from '../api/buckets'

vi.mock('../api/buckets', () => ({ bucketsApi: { list: vi.fn() } }))
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u', username: 'alex', is_admin: true }, logout: vi.fn() }),
}))

const list = vi.mocked(bucketsApi.list)
const bucket = (id: string, name: string, created: string) => ({ id, name, created_at: created })

function setViewport(wide: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('min-width') ? wide : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia
}

function wrap(ui: ReactNode, route = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </ThemeProvider>
    </QueryClientProvider>
  )
}

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => Array.from(m.keys())[i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  document.documentElement.removeAttribute('data-theme')
  setViewport(true)
  list.mockResolvedValue([])
})
afterEach(() => vi.clearAllMocks())

describe('useBucketScope', () => {
  const hook = () =>
    renderHook(() => useBucketScope(), {
      wrapper: ({ children }) => wrap(children) as React.ReactElement,
    })

  it('picks the only bucket when there is exactly one', async () => {
    list.mockResolvedValue([bucket('a', 'Household', '2026-01-01')])
    const { result } = hook()
    await waitFor(() => expect(result.current.bucketId).toBe('a'))
  })

  it('defaults to all with several buckets and remembers the choice', async () => {
    list.mockResolvedValue([bucket('a', 'A', '2026-01-01'), bucket('b', 'B', '2026-02-01')])
    const { result } = hook()
    await waitFor(() => expect(result.current.buckets).toHaveLength(2))
    expect(result.current.bucketId).toBe('all')
    act(() => result.current.setBucketId('b'))
    expect(result.current.bucketId).toBe('b')
    expect(localStorage.getItem('bucketScope')).toBe('b')
  })

  it('colours by creation order, stable across list order, wrapping at 8', async () => {
    const many = Array.from({ length: 9 }, (_, i) => bucket(`id${i}`, `B${i}`, `2026-01-0${i + 1}`))
    list.mockResolvedValue([...many].reverse())
    const { result } = hook()
    await waitFor(() => expect(result.current.buckets).toHaveLength(9))
    expect(result.current.bucketColor('id0')).toBe('var(--color-bucket-1)')
    expect(result.current.bucketColor('id8')).toBe('var(--color-bucket-1)')
    expect(result.current.bucketColor('id2')).toBe('var(--color-bucket-3)')
  })
})

describe('BottomBar', () => {
  it('has four destinations and marks the current one', () => {
    render(wrap(<BottomBar />, '/contracts'))
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.getByRole('link', { name: 'Contracts' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })
})

describe('ProfileMenu', () => {
  it('opens a menu, moves with arrows, closes on Escape and returns focus', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileMenu />))
    const trigger = screen.getByRole('button', { name: 'Account menu' })
    await user.click(trigger)
    const menu = screen.getByRole('menu', { name: 'Account menu' })
    expect(menu).toBeInTheDocument()
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(3)
    expect(screen.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('menuitemradio', { name: 'System' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('switches theme from the menu', async () => {
    const user = userEvent.setup()
    render(wrap(<ProfileMenu />))
    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  })

  it('is a sheet on phones with admin entries', async () => {
    setViewport(false)
    const user = userEvent.setup()
    render(wrap(<ProfileMenu />))
    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    expect(screen.getByRole('dialog', { name: 'Account menu' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '/settings/users')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
  })
})

describe('BucketSwitcher', () => {
  it('lists all buckets, each bucket and a manage link; choosing sets the scope', async () => {
    list.mockResolvedValue([bucket('a', 'A', '2026-01-01'), bucket('b', 'B', '2026-02-01')])
    const user = userEvent.setup()
    render(wrap(<BucketSwitcher />))
    await user.click(await screen.findByRole('button', { name: 'Bucket: All buckets' }))
    expect(await screen.findByRole('menuitemradio', { name: 'B' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Manage buckets' })).toHaveAttribute('href', '/settings/buckets')
    await user.click(screen.getByRole('menuitemradio', { name: 'B' }))
    expect(localStorage.getItem('bucketScope')).toBe('b')
    expect(screen.getByRole('button', { name: 'Bucket: B' })).toHaveFocus()
  })
})

describe('Layout', () => {
  function Page() {
    usePageChrome({ title: 'December 2026', actions: <button type="button">Select</button> }, [])
    return <p>body</p>
  }

  it('titles untitled routes from the route map and sets document.title', () => {
    render(
      wrap(
        <Routes>
          <Route element={<Layout />}>
            <Route path="contracts/*" element={<p>list</p>} />
          </Route>
        </Routes>,
        '/contracts',
      ),
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Contracts' })).toBeInTheDocument()
    expect(document.title).toBe('Contracts · SubControl')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })

  it('renders what a page publishes with usePageChrome', () => {
    render(
      wrap(
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Page />} />
          </Route>
        </Routes>,
      ),
    )
    expect(screen.getByRole('heading', { level: 1, name: 'December 2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument()
    expect(document.title).toBe('December 2026 · SubControl')
  })

  it('shows Add contract only on Home and Contracts', () => {
    render(
      wrap(
        <Routes>
          <Route element={<Layout />}>
            <Route path="chat" element={<p>chat</p>} />
          </Route>
        </Routes>,
        '/chat',
      ),
    )
    expect(screen.queryByRole('button', { name: 'Add contract' })).not.toBeInTheDocument()
  })
})
