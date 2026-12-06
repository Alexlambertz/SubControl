/**
 * Read-only, collapsed-by-default log of field-level edits for a
 * subscription or insurance. Deliberately unobtrusive — a plain text
 * toggle rather than a prominent panel — since most users will never open
 * it. History is only fetched once the user actually expands the panel.
 */

import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, ChevronDown, History as HistoryIcon } from 'lucide-react'
import type { HistoryEntry } from '../types'
import { INTERVAL_LABELS } from '../types'
import QueryError from './QueryError'

interface Props {
  queryKey: unknown[]
  queryFn: () => Promise<HistoryEntry[]>
  fieldLabels: Record<string, string>
}

function formatDay(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return value
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function formatValue(field: string, v: string | null): string {
  if (v === null || v === '') return '—'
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
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function ChangeHistory({ queryKey, queryFn, fieldLabels }: Props) {
  const [expanded, setExpanded] = useState(false)
  const regionId = useId()

  const { data: entries = [], isLoading, isError, refetch } = useQuery({
    queryKey,
    queryFn,
    enabled: expanded,
  })

  return (
    <div className="mt-6 pt-5 border-t border-gray-100">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-controls={regionId}
        className="flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-800 transition py-1"
      >
        {expanded ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
        <HistoryIcon size={13} aria-hidden="true" />
        History
      </button>

      <div id={regionId} className="mt-2" hidden={!expanded}>
        {expanded &&
          (isLoading ? (
            <p role="status" className="text-xs text-gray-500">Loading…</p>
          ) : isError ? (
            <QueryError what="history" onRetry={() => refetch()} className="text-xs" />
          ) : entries.length === 0 ? (
            <p className="text-xs text-gray-500">No changes recorded yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg overflow-hidden">
              {entries.map((entry) => (
                <li key={entry.id} className="px-3 py-2 text-xs">
                  <p className="text-gray-600">
                    <span className="font-medium text-gray-700">
                      {fieldLabels[entry.field] ?? entry.field}
                    </span>
                    {': '}
                    <span className="text-gray-500">{formatValue(entry.field, entry.old_value)}</span>
                    {' → '}
                    <span className="font-medium text-gray-800">
                      {formatValue(entry.field, entry.new_value)}
                    </span>
                  </p>
                  <p className="text-gray-500 mt-0.5">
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
