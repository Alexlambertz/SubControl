/**
 * Read-only, collapsed-by-default log of field-level edits for a
 * subscription or insurance. Deliberately unobtrusive — a plain text
 * toggle rather than a prominent panel — since most users will never open
 * it. History is only fetched once the user actually expands the panel.
 */

import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, ChevronRight, ChevronDown, History as HistoryIcon } from 'lucide-react'
import type { HistoryEntry } from '../types'
import { INTERVAL_LABELS } from '../types'
import Icon from './Icon'
import QueryError from './QueryError'
import Skeleton from './Skeleton'

interface Props {
  queryKey: unknown[]
  queryFn: () => Promise<HistoryEntry[]>
  fieldLabels: Record<string, string>
  /** Currency the amounts in the log are shown in. */
  currency: string
}

function formatDay(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return value
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

function formatValue(field: string, v: string | null, currency: string): string {
  if (v === null || v === '') return 'empty'
  if (field === 'amount' && Number.isFinite(Number(v))) {
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(Number(v))
  }
  if (field === 'recurring_interval') {
    return (INTERVAL_LABELS as Record<string, string>)[v] ?? v
  }
  if (/_date$/.test(field) && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDay(v)
  return v
}

function formatDate(value: string): string {
  // SQLite's datetime('now') yields "YYYY-MM-DD HH:MM:SS" in UTC with a
  // space separator, not a Date-parseable ISO string — normalize it.
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('de-DE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function ChangeHistory({ queryKey, queryFn, fieldLabels, currency }: Props) {
  const [expanded, setExpanded] = useState(false)
  const regionId = useId()

  const { data: entries = [], isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn,
    enabled: expanded,
  })

  return (
    <div className="mt-6 border-t border-hairline pt-3">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-controls={regionId}
        className="-ml-3 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-body font-bold text-action-text hover:bg-action-soft"
      >
        <Icon icon={HistoryIcon} />
        History
        <Icon icon={expanded ? ChevronDown : ChevronRight} />
      </button>

      <div id={regionId} className="mt-2" hidden={!expanded}>
        {expanded &&
          (isLoading ? (
            <div role="status" className="space-y-2">
              <span className="sr-only">Loading history…</span>
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : isError ? (
            <QueryError what="history" onRetry={() => refetch()} />
          ) : entries.length === 0 ? (
            <p className="text-body text-ink-muted">No changes recorded yet.</p>
          ) : (
            <ul className="divide-y divide-hairline">
              {entries.map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <p className="text-body break-words text-ink">
                    <span className="font-bold">{fieldLabels[entry.field] ?? entry.field.replace(/_/g, ' ')}</span>
                    {': '}
                    <span className="text-ink-muted">{formatValue(entry.field, entry.old_value, currency)}</span>
                    <Icon icon={ArrowRight} className="mx-1 inline align-text-bottom text-ink-muted" />
                    <span className="sr-only"> changed to </span>
                    <span className="font-bold">{formatValue(entry.field, entry.new_value, currency)}</span>
                  </p>
                  <p className="num mt-0.5 text-caption text-ink-muted">
                    {entry.changed_by_username} · {formatDate(entry.changed_at)}
                  </p>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </div>
  )
}
