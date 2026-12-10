/** Shared error state for failed queries — shown instead of the empty state. */

import Button from './Button'
import Notice from './Notice'

interface Props {
  /** What failed to load, e.g. "subscriptions". */
  what: string
  onRetry?: () => void
  className?: string
}

export default function QueryError({ what, onRetry, className }: Props) {
  return (
    <Notice
      variant="danger"
      className={className}
      action={
        onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : undefined
      }
    >
      Couldn’t load {what}. Check your connection and try again.
    </Notice>
  )
}
