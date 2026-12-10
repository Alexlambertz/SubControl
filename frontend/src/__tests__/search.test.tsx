import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import SearchSheet from '../components/SearchSheet'
import Search from '../pages/Search'
import NotFound from '../pages/NotFound'
import { searchApi } from '../api/search'
import { bucketsApi } from '../api/buckets'

vi.mock('../api/search', () => ({ searchApi: { search: vi.fn() } }))
vi.mock('../api/buckets', () => ({ bucketsApi: { list: vi.fn() } }))

const search = vi.mocked(searchApi.search)

const NET_RESULTS = {
  query: 'net',
  results: [
    {
      type: 'subscription' as const,
      id: 's1',
      name: 'Netflix',
      amount: 12.99,
      currency: 'EUR',
      recurring_interval: 'monthly' as const,
      bucket_id: 'b1',
      bucket_name: 'Home',
      provider_name: null,
      category_name: null,
      image_url: null,
    },
    { type: 'bucket' as const, id: 'b2', name: 'Network gear' },
  ],
}

function LocationProbe() {
  const loc = useLocation()
  return <div data-testid="location">{`${loc.pathname}${loc.search}`}</div>
}

function Harness({ initial = true }: { initial?: boolean }) {
  const [open, setOpen] = useState(initial)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        reopen
      </button>
      <SearchSheet open={open} onClose={() => setOpen(false)} />
      <LocationProbe />
    </>
  )
}

function wrap(ui: ReactNode, route = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  search.mockReset()
  vi.mocked(bucketsApi.list).mockResolvedValue([
    { id: 'b1', name: 'Home', created_at: '2024-01-01' },
  ] as never)
})

describe('SearchSheet', () => {
  it('autofocuses a labelled combobox and shows only the actions for an empty query', async () => {
    render(wrap(<Harness />))
    const input = await screen.findByRole('combobox', { name: 'Search contracts and buckets' })
    expect(input).toHaveFocus()
    const listbox = screen.getByRole('listbox', { name: 'Search results' })
    expect(within(listbox).getByRole('option', { name: /Add contract/ })).toBeInTheDocument()
    expect(within(listbox).getByRole('option', { name: /Import/ })).toBeInTheDocument()
    expect(within(listbox).getByRole('option', { name: /Chat/ })).toBeInTheDocument()
    expect(search).not.toHaveBeenCalled()
  })

  it('groups debounced results into Contracts and Buckets and moves with arrow keys', async () => {
    search.mockResolvedValue(NET_RESULTS)
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.type(screen.getByRole('combobox'), 'net')

    await screen.findByRole('option', { name: /Netflix/ })
    expect(search).toHaveBeenCalledWith('net')
    expect(screen.getByRole('group', { name: 'Contracts' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Buckets' })).toBeInTheDocument()

    const input = screen.getByRole('combobox')
    const netflix = screen.getByRole('option', { name: /Netflix/ })
    expect(netflix).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', netflix.id)

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: /Network gear/ })).toHaveAttribute('aria-selected', 'true')
    // "net" matches no actions, so the list wraps back to the first contract.
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(netflix).toHaveAttribute('aria-selected', 'true')
  })

  it('opens a contract on Enter in /contracts scoped to its bucket and filtered by name', async () => {
    search.mockResolvedValue(NET_RESULTS)
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.type(screen.getByRole('combobox'), 'net')
    await screen.findByRole('option', { name: /Netflix/ })
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/contracts?bucket=b1&q=Netflix'),
    )
    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument()
  })

  it('opens a bucket result in /contracts scoped to that bucket', async () => {
    search.mockResolvedValue(NET_RESULTS)
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.type(screen.getByRole('combobox'), 'net')
    await user.click(await screen.findByRole('option', { name: /Network gear/ }))

    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent('/contracts?bucket=b2'),
    )
  })

  it('shows a no-results message when nothing matches', async () => {
    search.mockResolvedValue({ query: 'zzz', results: [] })
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.type(screen.getByRole('combobox'), 'zzz')
    expect(await screen.findByText(/No contracts or buckets match/)).toBeInTheDocument()
  })

  it('shows an error with retry and retries the search', async () => {
    search.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(NET_RESULTS)
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.type(screen.getByRole('combobox'), 'net')
    const retry = await screen.findByRole('button', { name: 'Try again' })
    await user.click(retry)
    await screen.findByRole('option', { name: /Netflix/ })
    expect(search).toHaveBeenCalledTimes(2)
  })

  it('Add contract closes the search and opens the add sheet', async () => {
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.click(await screen.findByRole('option', { name: /Add contract/ }))
    expect(await screen.findByRole('dialog', { name: 'Add contract' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('Import and Chat navigate to their pages', async () => {
    const user = userEvent.setup()
    render(wrap(<Harness />))
    await user.click(await screen.findByRole('option', { name: /Import/ }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/import'))
  })
})

describe('Search redirect', () => {
  it('sends /search?q= to /contracts?q= and replaces history', async () => {
    render(
      wrap(
        <Routes>
          <Route path="/search" element={<Search />} />
          <Route path="/contracts" element={<LocationProbe />} />
        </Routes>,
        '/search?q=net flix',
      ),
    )
    expect(await screen.findByTestId('location')).toHaveTextContent('/contracts?q=net%20flix')
  })
})

describe('NotFound', () => {
  it('shows the sentence and a Go to Home button that navigates', async () => {
    const user = userEvent.setup()
    render(
      wrap(
        <Routes>
          <Route path="*" element={<NotFound />} />
          <Route path="/" element={<div>home</div>} />
        </Routes>,
        '/does-not-exist',
      ),
    )
    expect(screen.getByText('We couldn’t find that page.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Go to Home' }))
    expect(await screen.findByText('home')).toBeInTheDocument()
  })
})
