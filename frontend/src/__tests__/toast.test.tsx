import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { ToastProvider, useToast, TOAST_MS, type ToastOptions } from '../components/Toast'

function Trigger({ toast }: { toast: ToastOptions }) {
  const show = useToast()
  return <button onClick={() => show(toast)}>Show</button>
}

function open(run: () => Promise<unknown> = () => Promise.resolve()) {
  render(
    <ToastProvider>
      <Trigger
        toast={{
          message: 'Added Netflix. Next charge Dec 3.',
          undo: { run, done: 'Removed Netflix.', failed: 'Couldn’t undo. Netflix is still in your contracts.' },
        }}
      />
    </ToastProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Show' }))
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Toast', () => {
  it('announces the message in a status region and dismisses itself', async () => {
    open()
    expect(screen.getByRole('status')).toHaveTextContent('Added Netflix. Next charge Dec 3.')
    await advance(TOAST_MS - 100)
    expect(screen.getByText(/Added Netflix/)).toBeInTheDocument()
    await advance(200)
    expect(screen.queryByText(/Added Netflix/)).not.toBeInTheDocument()
  })

  it('waits while hovered or focused, then finishes the remaining time', async () => {
    open()
    await advance(4000)
    const card = screen.getByText(/Added Netflix/).parentElement!
    fireEvent.mouseEnter(card)
    await advance(TOAST_MS * 2)
    expect(screen.getByText(/Added Netflix/)).toBeInTheDocument()
    fireEvent.mouseLeave(card)
    act(() => screen.getByRole('button', { name: 'Undo' }).focus())
    await advance(TOAST_MS * 2)
    expect(screen.getByText(/Added Netflix/)).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: 'Undo' }).blur())
    await advance(2100)
    expect(screen.queryByText(/Added Netflix/)).not.toBeInTheDocument()
  })

  it('undoes once and says so', async () => {
    const run = vi.fn(() => Promise.resolve())
    open(run)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await advance(0)
    expect(run).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Removed Netflix.')
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('stays with an error and a retry when undo fails', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined)
    open(run)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await advance(TOAST_MS * 2)
    expect(screen.getByRole('status')).toHaveTextContent('Couldn’t undo. Netflix is still in your contracts.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await advance(0)
    expect(screen.getByRole('status')).toHaveTextContent('Removed Netflix.')
  })

  it('can be dismissed', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(/Added Netflix/)).not.toBeInTheDocument()
  })
})
