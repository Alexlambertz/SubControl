import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import Chat from '../pages/Chat'
import { sendChatMessage, chatConversationsApi } from '../api/chat'

vi.mock('../api/chat', () => ({
  sendChatMessage: vi.fn(),
  chatConversationsApi: { list: vi.fn(), get: vi.fn(), delete: vi.fn() },
}))

const CONVERSATION = {
  id: 'c1',
  title: 'Netflix review',
  created_at: '2026-12-01 10:00:00',
  updated_at: '2026-12-01 10:00:00',
}

function renderChat() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Chat />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn()
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(chatConversationsApi.list).mockResolvedValue([])
  vi.mocked(sendChatMessage).mockResolvedValue(undefined)
})

describe('Chat empty state', () => {
  it('offers three suggested prompts that fill and send', async () => {
    renderChat()
    const prompts = ["What's due this month?", 'Which contracts end soon?', 'Add Netflix, 12,99 € monthly']
    for (const p of prompts) {
      expect(screen.getByRole('button', { name: p })).toBeInTheDocument()
    }

    await userEvent.click(screen.getByRole('button', { name: 'Which contracts end soon?' }))

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(vi.mocked(sendChatMessage).mock.calls[0][0].message).toBe('Which contracts end soon?')
    expect(screen.getByRole('log')).toHaveTextContent('Which contracts end soon?')
  })
})

describe('Chat input', () => {
  it('sends on Enter but not while an IME composition is confirming', async () => {
    renderChat()
    const textarea = screen.getByRole('textbox', { name: 'Message' })
    await userEvent.type(textarea, 'Hallo')

    fireEvent.keyDown(textarea, { key: 'Enter', isComposing: true })
    expect(sendChatMessage).not.toHaveBeenCalled()

    fireEvent.keyDown(textarea, { key: 'Enter' })
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(vi.mocked(sendChatMessage).mock.calls[0][0].message).toBe('Hallo')
  })

  it('accepts only .csv attachments', async () => {
    renderChat()
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    const txt = new File(['a,b'], 'notes.txt', { type: 'text/plain' })
    await userEvent.upload(input, txt, { applyAccept: false })

    expect(await screen.findByRole('alert')).toHaveTextContent('Only .csv files are supported.')
    expect(screen.queryByText('notes.txt')).toBeNull()
  })

  it('sends an attached CSV with a default instruction and its content', async () => {
    renderChat()
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await userEvent.upload(input, new File(['name,amount\nNetflix,12.99'], 'subs.csv', { type: 'text/csv' }))

    expect(await screen.findByText('subs.csv')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    const payload = vi.mocked(sendChatMessage).mock.calls[0][0]
    expect(payload.message).toBe('Please process the attached CSV file.')
    expect(payload.csv_content).toBe('name,amount\nNetflix,12.99')
  })

  it('shows Stop instead of Send while streaming and aborts the request', async () => {
    let captured: AbortSignal | undefined
    vi.mocked(sendChatMessage).mockImplementation(
      (_payload, _onChunk, _onDone, signal) =>
        new Promise<void>((_resolve, reject) => {
          captured = signal
          signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    renderChat()
    await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'Long answer')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))

    await userEvent.click(await screen.findByRole('button', { name: 'Stop response' }))
    expect(captured?.aborted).toBe(true)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument())
  })

  it('links a failed reply to the AI settings', async () => {
    vi.mocked(sendChatMessage).mockRejectedValue(new Error('boom'))
    renderChat()
    await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'Hi{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t get a response.')
    expect(screen.getByRole('link', { name: 'Check your AI settings' })).toHaveAttribute('href', '/settings')
  })
})

describe('Chat history', () => {
  it('shows an error with retry when the list fails to load', async () => {
    vi.mocked(chatConversationsApi.list)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([CONVERSATION])
    renderChat()

    const retry = (await screen.findAllByRole('button', { name: 'Try again' }))[0]
    await userEvent.click(retry)

    expect((await screen.findAllByText('Netflix review'))[0]).toBeInTheDocument()
    expect(chatConversationsApi.list).toHaveBeenCalledTimes(2)
  })

  it('asks before deleting and keeps the dialog open with an error when delete fails', async () => {
    vi.mocked(chatConversationsApi.list).mockResolvedValue([CONVERSATION])
    vi.mocked(chatConversationsApi.delete).mockRejectedValue(new Error('nope'))
    renderChat()

    await userEvent.click((await screen.findAllByRole('button', { name: 'Delete conversation Netflix review' }))[0])
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('This cannot be undone.')

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Couldn’t delete this conversation. Try again.')).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(chatConversationsApi.delete).toHaveBeenCalledWith('c1')
  })
})
