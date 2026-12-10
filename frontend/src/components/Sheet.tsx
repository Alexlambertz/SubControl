/**
 * Bottom sheet below 768px, centred dialog from 768px up.
 * Same focus trap, Escape, dirty guard and nesting rules as Modal (useDialogBehavior).
 */

import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import clsx from 'clsx'
import Icon from './Icon'
import IconButton from './IconButton'
import { useDialogBehavior } from './Modal'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  hideTitle?: boolean
  description?: string
  /** Tailwind max-width class for the dialog layout (>=768px). */
  widthClass?: string
  dirty?: boolean
  busy?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  hideClose?: boolean
}

export default function Sheet({
  title,
  onClose,
  children,
  hideTitle = false,
  description,
  widthClass = 'md:max-w-lg',
  dirty = false,
  busy = false,
  initialFocusRef,
  hideClose = false,
}: Props) {
  const { titleId, descId, panelRef, requestClose } = useDialogBehavior({
    onClose,
    dirty,
    busy,
    initialFocusRef,
  })

  // Portalled so an ancestor stacking context (the sticky header) can never sit above it.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
      <div
        className="sheet-backdrop absolute inset-0 bg-scrim"
        onClick={requestClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={clsx(
          'sheet-panel relative flex max-h-[92dvh] w-full flex-col overflow-y-auto bg-surface text-ink shadow-float outline-none',
          'rounded-t-sheet pb-[env(safe-area-inset-bottom)] md:mx-4 md:rounded-card md:pb-0',
          widthClass,
        )}
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-hairline md:hidden" />
        {hideTitle ? (
          <h2 id={titleId} className="sr-only">
            {title}
          </h2>
        ) : null}
        {!hideTitle || !hideClose ? (
          <div className="flex items-start justify-between gap-4 px-5 pt-3 md:px-6 md:pt-5">
            {hideTitle ? (
              <span />
            ) : (
              <h2 id={titleId} className="text-title font-extrabold text-ink">
                {title}
              </h2>
            )}
            {hideClose ? null : (
              <IconButton
                onClick={requestClose}
                disabled={busy}
                aria-label={`Close ${title}`}
                className="-mr-2 -mt-1"
              >
                <Icon icon={X} />
              </IconButton>
            )}
          </div>
        ) : null}
        {description ? (
          <p id={descId} className="sr-only">
            {description}
          </p>
        ) : null}
        <div className="px-5 pb-5 pt-3 md:px-6 md:pb-6">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
