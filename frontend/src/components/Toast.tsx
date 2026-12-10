/**
 * Confirmation toast with an optional Undo, hosted by the shell. One at a time.
 * It dismisses itself after a few seconds, but never while hovered, focused,
 * undoing, or showing a failed undo.
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import Button from './Button'
import Icon from './Icon'
import IconButton from './IconButton'

export interface ToastOptions {
  message: string
  undo?: {
    run: () => Promise<unknown>
    /** Shown after a successful undo. */
    done: string
    /** Shown when the undo fails, with a retry. */
    failed: string
  }
}

export const TOAST_MS = 6000

const ToastContext = createContext<(toast: ToastOptions) => void>(() => {})

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext)
}

function ToastCard({ message, undo, onDismiss }: ToastOptions & { onDismiss: () => void }) {
  const [phase, setPhase] = useState<'idle' | 'undoing' | 'undone' | 'failed'>('idle')
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const remaining = useRef(TOAST_MS)
  const dismissRef = useRef<HTMLButtonElement>(null)
  const running = !hovered && !focused && (phase === 'idle' || phase === 'undone')

  useEffect(() => {
    if (!running) return
    const started = Date.now()
    const timer = window.setTimeout(onDismiss, remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current -= Date.now() - started
    }
  }, [running, onDismiss])

  const runUndo = async () => {
    if (!undo || phase === 'undoing') return
    setPhase('undoing')
    try {
      await undo.run()
      // The Undo button is about to disappear; keep focus inside the toast if it had it.
      if (focused) dismissRef.current?.focus()
      remaining.current = TOAST_MS
      setPhase('undone')
    } catch {
      setPhase('failed')
    }
  }

  const text = phase === 'undone' ? undo?.done : phase === 'failed' ? undo?.failed : message

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false)
      }}
      className="pointer-events-auto flex flex-wrap items-center justify-end gap-x-2 rounded-card border border-hairline bg-surface py-2 pl-5 pr-2 text-ink shadow-float"
    >
      <p className={`min-w-0 flex-1 basis-48 break-words text-body font-bold ${phase === 'failed' ? 'text-danger' : ''}`}>
        {text}
      </p>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {undo && phase !== 'undone' ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void runUndo()}
            aria-disabled={phase === 'undoing' || undefined}
          >
            {phase === 'undoing' ? 'Undoing…' : phase === 'failed' ? 'Try again' : 'Undo'}
          </Button>
        ) : null}
        <IconButton ref={dismissRef} aria-label="Dismiss" onClick={onDismiss}>
          <Icon icon={X} />
        </IconButton>
      </div>
    </div>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null)
  const nextId = useRef(0)
  const show = useCallback((options: ToastOptions) => {
    nextId.current += 1
    setToast({ ...options, id: nextId.current })
  }, [])
  const dismiss = useCallback(() => setToast(null), [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* Always mounted so screen readers pick up the message. Sits above the floating button and bottom bar. */}
      <div
        role="status"
        data-toast-host
        className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+9rem)] z-40 mx-auto max-w-md lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0 lg:w-[26rem]"
      >
        {toast ? <ToastCard key={toast.id} {...toast} onDismiss={dismiss} /> : null}
      </div>
    </ToastContext.Provider>
  )
}
