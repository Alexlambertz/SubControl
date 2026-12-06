/**
 * Field-by-field review UI for AI-suggested updates derived from an
 * uploaded attachment (see FindInsurancesPanel/AiDocumentImportPanel for
 * the sibling "propose new record" flow — this one proposes edits to an
 * *existing* subscription/insurance instead).
 *
 * Every field shown here already passed the backend's "actually differs
 * from the current value" filter, so all rows start pre-checked — the user
 * deselects what they don't want rather than opting in field by field.
 */

import { useId, useState } from 'react'
import { Sparkles, Check, X } from 'lucide-react'
import { INTERVAL_LABELS } from '../types'
import type { RecurringInterval } from '../types'

type UpdateValue = string | number | null

interface Props {
  updates: Record<string, UpdateValue>
  currentValues: Record<string, unknown>
  fieldLabels: Record<string, string>
  onApply: (selected: Record<string, UpdateValue>) => void | Promise<void>
  onDismiss: () => void
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function formatValue(field: string, v: unknown, currency: string): string {
  if (v === null || v === undefined || v === '') return 'Not set'
  if (field === 'recurring_interval' && typeof v === 'string' && v in INTERVAL_LABELS) {
    return INTERVAL_LABELS[v as RecurringInterval]
  }
  if ((field === 'recurring_date' || field === 'end_date') && typeof v === 'string') {
    const m = ISO_DATE.exec(v)
    return m ? `${m[3]}.${m[2]}.${m[1]}` : v
  }
  if (field === 'amount' && (typeof v === 'number' || typeof v === 'string')) {
    const n = Number(v)
    if (Number.isFinite(n)) {
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n)
      } catch {
        return String(n)
      }
    }
  }
  return String(v)
}

export default function FieldUpdateReview({
  updates,
  currentValues,
  fieldLabels,
  onApply,
  onDismiss,
}: Props) {
  const fields = Object.keys(updates)
  const [selected, setSelected] = useState<Set<string>>(new Set(fields))
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const headingId = useId()

  const toggle = (field: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(field)) next.delete(field)
      else next.add(field)
      return next
    })
  }

  const handleApply = async () => {
    const chosen: Record<string, UpdateValue> = {}
    for (const field of fields) {
      if (selected.has(field)) chosen[field] = updates[field]
    }
    setApplying(true)
    setError('')
    try {
      await onApply(chosen)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setApplying(false)
    }
  }

  if (fields.length === 0) return null

  const cur = updates.currency ?? currentValues.currency
  const currency = typeof cur === 'string' && /^[A-Z]{3}$/.test(cur) ? cur : 'EUR'

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-blue-200 bg-blue-50 p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <Sparkles size={15} className="text-blue-600" aria-hidden="true" />
        <h3 id={headingId} className="text-sm font-semibold text-blue-900">
          This document suggests {fields.length} update{fields.length !== 1 ? 's' : ''}
        </h3>
      </div>

      <ul className="divide-y divide-blue-100 border border-blue-100 rounded-lg overflow-hidden bg-white">
        {fields.map((field) => {
          const inputId = `${headingId}-${field}`
          return (
            <li key={field} className="flex items-start gap-3 px-3 py-2 text-sm">
              <input
                id={inputId}
                type="checkbox"
                checked={selected.has(field)}
                onChange={() => toggle(field)}
                className="mt-1 shrink-0"
              />
              <label htmlFor={inputId} className="flex-1 min-w-0 cursor-pointer">
                <span className="block text-xs font-medium text-gray-600">
                  {fieldLabels[field] ?? field}
                </span>
                <span className="block text-gray-700 break-words">
                  <span>{formatValue(field, currentValues[field], currency)}</span>
                  <span aria-hidden="true"> → </span>
                  <span className="sr-only">, changes to </span>
                  <span className="font-medium text-blue-700">
                    {formatValue(field, updates[field], currency)}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      {error ? (
        <p role="alert" className="text-xs text-red-700">
          Could not apply the updates: {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDismiss}
          disabled={applying}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
        >
          <X size={13} aria-hidden="true" />
          Dismiss
        </button>
        <button
          type="button"
          onClick={handleApply}
          disabled={selected.size === 0 || applying}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition"
        >
          <Check size={13} aria-hidden="true" />
          {applying ? 'Applying…' : `Apply ${selected.size} selected`}
        </button>
      </div>
    </section>
  )
}
