/**
 * Accessible modal dialog primitive.
 *
 * - role="dialog"/"alertdialog", aria-modal, aria-labelledby/-describedby
 * - Escape closes (via onClose), focus is trapped, background is inert
 * - Initial focus goes to `initialFocusRef` or the first focusable element,
 *   focus returns to the previously focused element on close
 * - `dirty` asks before discarding via backdrop click / Escape
 *
 * Usage:
 *   <Modal title="Edit" onClose={close} dirty={isDirty}>…</Modal>
 */

import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** Visually hide the title (it still labels the dialog). */
  hideTitle?: boolean
  role?: 'dialog' | 'alertdialog'
  description?: string
  /** Tailwind max-width class for the panel. */
  widthClass?: string
  /** Unsaved changes: ask before closing through backdrop / Escape. */
  dirty?: boolean
  /** Block closing entirely (e.g. while saving). */
  busy?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  /** Hide the built-in close (X) button. */
  hideClose?: boolean
}

/** Open dialogs, innermost last: only the topmost one handles Escape and Tab. */
const openModals: symbol[] = []

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export default function Modal({
  title,
  onClose,
  children,
  hideTitle = false,
  role = 'dialog',
  description,
  widthClass = 'max-w-lg',
  dirty = false,
  busy = false,
  initialFocusRef,
  hideClose = false,
}: Props) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  const stateRef = useRef({ dirty, busy })

  useEffect(() => {
    closeRef.current = onClose
    stateRef.current = { dirty, busy }
  })

  function requestClose() {
    const { dirty: d, busy: b } = stateRef.current
    if (b) return
    if (d && !window.confirm('Discard your unsaved changes?')) return
    closeRef.current()
  }

  useEffect(() => {
    const id = Symbol('modal')
    openModals.push(id)
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const target =
      initialFocusRef?.current ?? panel?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel?.querySelector<HTMLElement>(FOCUSABLE) ?? panel
    target?.focus()

    // Lock background scroll while open.
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(e: KeyboardEvent) {
      if (openModals[openModals.length - 1] !== id) return
      if (e.key === 'Escape') {
        e.stopPropagation()
        requestClose()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      )
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || !panel.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      openModals.splice(openModals.indexOf(id), 1)
      document.body.style.overflow = openModals.length ? 'hidden' : prevOverflow
      previous?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={requestClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={`relative bg-white shadow-xl w-full ${widthClass} sm:mx-4 max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl outline-none`}
      >
        {hideTitle ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : null}
        {!hideTitle || !hideClose ? (
          <div className="flex items-start justify-between gap-4 px-6 pt-5">
            {hideTitle ? (
              <span />
            ) : (
              <h2 id={titleId} className="text-lg font-semibold text-gray-900">
                {title}
              </h2>
            )}
            {hideClose ? null : (
              <button
                type="button"
                onClick={requestClose}
                disabled={busy}
                aria-label={`Close ${title}`}
                className="-mr-2 -mt-1 p-2.5 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : null}
        {description ? (
          <p id={descId} className="sr-only">
            {description}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  )
}
