/** Shared error state for failed queries — shown instead of the empty state. */

import { AlertCircle } from 'lucide-react'

interface Props {
  /** What failed to load, e.g. "subscriptions". */
  what: string
  onRetry?: () => void
  className?: string
}

export default function QueryError({ what, onRetry, className = '' }: Props) {
  return (
    <div
      role="alert"
      className={`flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 ${className}`}
    >
      <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
      <span className="flex-1">Couldn’t load {what}. Check your connection and try again.</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium text-red-800 hover:bg-red-100"
        >
          Try again
        </button>
      ) : null}
    </div>
  )
}
