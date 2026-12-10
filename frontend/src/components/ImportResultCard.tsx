/**
 * Summary of an import run: how many succeeded, which ones failed and why.
 * Every failed item stays listed by name so the user can act on it.
 */

import { useId, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import Button from './Button'
import Card from './Card'
import Icon from './Icon'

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
    <Card as="section" aria-labelledby={headingId} className="space-y-4">
      <h3 id={headingId} className="text-body font-bold text-ink">
        {title}
      </h3>

      <div role="status" className="space-y-1.5">
        <p className="flex items-center gap-2 text-body font-bold text-success">
          <Icon icon={CheckCircle2} className="shrink-0" />
          <span>
            <span className="num">{successCount}</span> {successLabel}
          </span>
        </p>
        {notes ? <div className="pl-7 text-body text-ink-soft">{notes}</div> : null}
      </div>

      {failures.length > 0 && (
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-body font-bold text-danger">
            <Icon icon={AlertCircle} className="shrink-0" />
            <span>
              <span className="num">{failures.length}</span> not imported
            </span>
          </p>
          <ul className="divide-y divide-hairline overflow-hidden rounded-field border border-hairline text-caption">
            {failures.map((failure, i) => (
              <li key={i} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-4">
                <span className="break-words font-bold text-ink sm:max-w-[40%] sm:shrink-0">{failure.label}</span>
                <span className="break-words text-danger">{failure.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {footer}

      {onDismiss && (
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          Dismiss
        </Button>
      )}
    </Card>
  )
}
