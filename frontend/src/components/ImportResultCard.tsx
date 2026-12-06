/**
 * Summary of an import run: how many succeeded, which ones failed and why.
 * Failures are listed by name so the user can act on them.
 */

import { useId, type ReactNode } from 'react'
import { AlertCircle, CheckCircle, X } from 'lucide-react'

export interface ImportFailure {
  label: string
  message: string
}

interface Props {
  title: string
  successCount: number
  /** Text after the count, e.g. "subscriptions imported". */
  successLabel: string
  failures?: ImportFailure[]
  notes?: ReactNode
  footer?: ReactNode
  onDismiss?: () => void
}

export default function ImportResultCard({
  title,
  successCount,
  successLabel,
  failures = [],
  notes,
  footer,
  onDismiss,
}: Props) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="bg-white rounded-2xl border border-gray-200 p-6 space-y-3"
    >
      <h3 id={headingId} className="text-sm font-semibold text-gray-800">
        {title}
      </h3>

      <div role="status" className="space-y-1.5">
        <p className="flex items-center gap-1.5 text-sm text-green-700">
          <CheckCircle size={16} className="text-green-600 shrink-0" aria-hidden="true" />
          <span>
            <strong>{successCount}</strong> {successLabel}
          </span>
        </p>
        {notes ? <div className="text-sm text-gray-700 pl-6">{notes}</div> : null}
      </div>

      {failures.length > 0 && (
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-sm text-red-700">
            <AlertCircle size={16} className="text-red-600 shrink-0" aria-hidden="true" />
            <span>
              <strong>{failures.length}</strong> failed
            </span>
          </p>
          <ul className="border border-red-100 rounded-lg divide-y divide-red-50 text-xs">
            {failures.map((failure, i) => (
              <li key={i} className="px-3 py-2 flex flex-col sm:flex-row gap-1 sm:gap-3">
                <span className="font-medium text-gray-800 sm:shrink-0 sm:max-w-[40%] break-words">
                  {failure.label}
                </span>
                <span className="text-red-800 break-words">{failure.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {footer}

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900 py-1"
        >
          <X size={12} aria-hidden="true" /> Dismiss
        </button>
      )}
    </section>
  )
}
