import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
import ContractSheet from '../components/ContractSheet'
import AddContractSheet from '../components/AddContractSheet'
import { ToastProvider } from '../components/Toast'
import { subscriptionsApi } from '../api/subscriptions'
import { insurancesApi } from '../api/insurances'
import type { Subscription } from '../types'

vi.mock('../api/client', () => ({ get: vi.fn().mockResolvedValue([]) }))
vi.mock('../api/owners', () => ({ ownersApi: { list: vi.fn().mockResolvedValue([]) } }))
vi.mock('../api/buckets', () => ({
  bucketsApi: {
    list: vi.fn().mockResolvedValue([{ id: 'b1', name: 'Household', created_at: '2026-01-01' }]),
  },
}))
vi.mock('../api/subscriptions', () => ({
  subscriptionsApi: {
    get: vi.fn(),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue(undefined),
    uploadAttachment: vi.fn(),
    getHistory: vi.fn().mockResolvedValue([]),
  },
}))
vi.mock('../api/insurances', () => ({
  insurancesApi: { get: vi.fn(), create: vi.fn().mockResolvedValue({}), update: vi.fn() },
}))

const SUB: Subscription = {
  id: 's1',
  bucket_id: 'b1',
  name: 'Netflix',
  provider_name: 'Netflix',
  recurring_interval: 'monthly',
  recurring_date: null,
  end_date: null,
  amount: 12.99,
  currency: 'EUR',
  image_url: null,
  category_name: null,
  owner_name: null,
  ignore_duplicate: false,
  created_at: '',
  updated_at: '',
  attachments: [],
}

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  )
}

function renderAdd(kind: 'subscription' | 'insurance' = 'subscription') {
  const onClose = vi.fn()
  const onSaved = vi.fn()
  wrap(<ContractSheet bucketId="b1" kind={kind} onClose={onClose} onSaved={onSaved} />)
  return { onClose, onSaved, user: userEvent.setup() }
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Netflix')
  await user.type(screen.getByLabelText('Company'), 'Netflix Inc')
  await user.type(screen.getByLabelText('Amount'), '12.99')
}

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ContractForm: create', () => {
  it('confirms the add and undoes it by deleting the new record', async () => {
    vi.mocked(subscriptionsApi.create).mockResolvedValueOnce({ ...SUB, id: 'new1' })
    wrap(
      <ToastProvider>
        <ContractSheet bucketId="b1" kind="subscription" onClose={vi.fn()} onSaved={vi.fn()} />
      </ToastProvider>,
    )
    const user = userEvent.setup()
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    expect(await screen.findByText('Added Netflix.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(subscriptionsApi.delete).toHaveBeenCalledWith('b1', 'new1')
    expect(await screen.findByText('Removed Netflix.')).toBeInTheDocument()
  })

  it('is a dialog with the agreed field names', () => {
    renderAdd()
    const dialog = screen.getByRole('dialog', { name: 'Add contract' })
    for (const label of ['Name', 'Company', 'Amount', 'Currency', 'How often', 'Owner', 'Category']) {
      expect(within(dialog).getByLabelText(label)).toBeInTheDocument()
    }
    expect(within(dialog).getByRole('group', { name: 'Last payment' })).toBeInTheDocument()
    expect(within(dialog).getByRole('group', { name: 'Ends' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('sends company as provider_name for a subscription', async () => {
    const { user, onSaved } = renderAdd()
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(subscriptionsApi.create).toHaveBeenCalledWith('b1', {
      name: 'Netflix',
      provider_name: 'Netflix Inc',
      recurring_interval: 'monthly',
      recurring_date: null,
      end_date: null,
      amount: 12.99,
      currency: 'EUR',
      category_name: null,
      owner_name: null,
    })
  })

  it('sends company as insurer, with policy number and notes, for an insurance', async () => {
    const { user, onSaved } = renderAdd()
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'Insurance' }))
    await user.click(screen.getByRole('button', { name: 'More' }))
    await user.type(screen.getByLabelText('Policy number'), 'POL-1')
    await user.type(screen.getByLabelText('Notes'), 'Family')
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(subscriptionsApi.create).not.toHaveBeenCalled()
    expect(insurancesApi.create).toHaveBeenCalledWith('b1', {
      name: 'Netflix',
      insurer: 'Netflix Inc',
      policy_number: 'POL-1',
      notes: 'Family',
      recurring_interval: 'yearly',
      recurring_date: null,
      end_date: null,
      amount: 12.99,
      currency: 'EUR',
      category_name: null,
      owner_name: null,
    })
  })

  it('shows a server error as an alert and stays open', async () => {
    vi.mocked(subscriptionsApi.create).mockRejectedValueOnce(new Error('API 500: boom'))
    const { user, onSaved } = renderAdd()
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('boom')
    expect(onSaved).not.toHaveBeenCalled()
  })
})

describe('ContractForm: validation', () => {
  it('flags every missing field and focuses the first one', async () => {
    const { user } = renderAdd()
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    const name = screen.getByLabelText('Name')
    expect(name).toHaveFocus()
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription('Enter a name.')
    expect(screen.getByLabelText('Company')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true')
    expect(subscriptionsApi.create).not.toHaveBeenCalled()
  })

  it('does not save a half-typed date', async () => {
    const { user } = renderAdd()
    await fillRequired(user)
    const ends = screen.getByRole('group', { name: 'Ends' })
    await user.type(within(ends).getByLabelText('Day'), '12')
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    expect(within(ends).getByLabelText('Day')).toHaveFocus()
    expect(subscriptionsApi.create).not.toHaveBeenCalled()
  })

  it('requires an amount above 0 for insurance only', async () => {
    const { user } = renderAdd('insurance')
    await user.type(screen.getByLabelText('Amount'), '0')
    await user.click(screen.getByRole('button', { name: 'Add contract' }))
    expect(screen.getByText('Enter an amount greater than 0.')).toBeInTheDocument()
  })
})

describe('ContractForm: unsaved changes', () => {
  it('closes without asking when nothing changed', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const { user, onClose } = renderAdd()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(confirm).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it.each([
    ['Cancel', (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', (u: ReturnType<typeof userEvent.setup>) => u.keyboard('{Escape}')],
    ['the close button', (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: 'Close Add contract' }))],
  ])('asks before discarding via %s', async (_label, close) => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { user, onClose } = renderAdd()
    await user.type(screen.getByLabelText('Name'), 'Draft')
    await close(user)
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await close(user)
    expect(onClose).toHaveBeenCalled()
  })
})

describe('ContractSheet: edit', () => {
  it('loads the contract and saves changes', async () => {
    vi.mocked(subscriptionsApi.get).mockResolvedValue(SUB)
    const onSaved = vi.fn()
    const user = userEvent.setup()
    wrap(<ContractSheet bucketId="b1" kind="subscription" contractId="s1" onClose={vi.fn()} onSaved={onSaved} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    const amount = await screen.findByLabelText('Amount')
    expect(screen.getByRole('dialog', { name: 'Edit contract' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Kind' })).not.toBeInTheDocument()
    await user.clear(amount)
    await user.type(amount, '19.99')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(subscriptionsApi.update).toHaveBeenCalledWith('b1', 's1', expect.objectContaining({ amount: 19.99 }))
  })

  it('shows an error with retry when the contract cannot be loaded', async () => {
    vi.mocked(subscriptionsApi.get).mockRejectedValue(new Error('nope'))
    wrap(<ContractSheet bucketId="b1" kind="subscription" contractId="s1" onClose={vi.fn()} onSaved={vi.fn()} />)
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('never overwrites a field the user edited after uploading', async () => {
    vi.mocked(subscriptionsApi.get).mockResolvedValue(SUB)
    vi.mocked(subscriptionsApi.uploadAttachment).mockResolvedValue({
      attachment: { id: 'a1', filename: 'bill.pdf', content_type: 'application/pdf', size_bytes: 10, uploaded_at: '' },
      suggested_updates: { amount: 15, name: 'Netflix Premium' },
    })
    vi.mocked(subscriptionsApi.update).mockResolvedValue({ ...SUB, name: 'Netflix Premium' })
    const user = userEvent.setup()
    wrap(<ContractSheet bucketId="b1" kind="subscription" contractId="s1" onClose={vi.fn()} onSaved={vi.fn()} />)
    await user.upload(
      await screen.findByLabelText('Attach documents'),
      new File(['x'], 'bill.pdf', { type: 'application/pdf' }),
    )
    expect(await screen.findByText('Suggested changes')).toBeInTheDocument()
    expect(subscriptionsApi.update).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText('Amount'))
    await user.type(screen.getByLabelText('Amount'), '20')
    await user.click(screen.getByRole('button', { name: 'Apply 2 selected' }))
    await screen.findByText('Kept your edits to Amount.')
    expect(subscriptionsApi.update).toHaveBeenCalledWith('b1', 's1', { name: 'Netflix Premium' })
    expect(screen.getByLabelText('Amount')).toHaveValue(20)
    expect(screen.getByLabelText('Name')).toHaveValue('Netflix Premium')
  })
})

describe('AddContractSheet', () => {
  function Where() {
    const l = useLocation()
    return <output>{l.pathname + l.search}</output>
  }

  it('offers three ways in, then opens the form', async () => {
    const user = userEvent.setup()
    wrap(<AddContractSheet bucketId="b1" onClose={vi.fn()} />)
    expect(screen.getByRole('dialog', { name: 'Add contract' })).toBeInTheDocument()
    for (const name of ['Type it in', 'From a document', 'From a CSV']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    await user.click(screen.getByRole('button', { name: 'Type it in' }))
    expect(screen.getByLabelText('Name')).toHaveFocus()
  })

  it('returns focus to the opener after going from the entry sheet to the form', async () => {
    function Opener() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          {open ? <AddContractSheet bucketId="b1" onClose={() => setOpen(false)} /> : null}
        </>
      )
    }
    const user = userEvent.setup()
    wrap(<Opener />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    await user.click(screen.getByRole('button', { name: 'Type it in' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus()
  })

  it.each([
    ['From a document', '/import?tab=document'],
    ['From a CSV', '/import?tab=csv'],
  ])('%s goes to the import page', async (name, url) => {
    const onClose = vi.fn()
    const user = userEvent.setup()
    wrap(
      <>
        <AddContractSheet bucketId="b1" onClose={onClose} />
        <Where />
      </>,
    )
    await user.click(screen.getByRole('button', { name }))
    expect(onClose).toHaveBeenCalled()
    expect(screen.getByText(url)).toBeInTheDocument()
  })
})
