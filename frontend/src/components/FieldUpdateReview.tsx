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
import { INTERVAL_LABELS } from '../types'
import type { RecurringInterval } from '../types'
import Button from './Button'
import Notice from './Notice'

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
        return new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(n)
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
      setError(e instanceof Error ? e.message : 'try again.')
    } finally {
      setApplying(false)
    }
  }

  if (fields.length === 0) return null

  const cur = updates.currency ?? currentValues.currency
  const currency = typeof cur === 'string' && /^[A-Z]{3}$/.test(cur) ? cur : 'EUR'

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div>
        <h4 id={headingId} className="text-body font-extrabold text-ink">
          Suggested changes
        </h4>
        <p className="text-caption text-ink-soft">
          This document suggests {fields.length} update{fields.length !== 1 ? 's' : ''}. Nothing
          changes until you apply.
        </p>
      </div>

      <ul className="divide-y divide-hairline border-y border-hairline">
        {fields.map((field) => {
          const inputId = `${headingId}-${field}`
          return (
            <li key={field}>
              <label htmlFor={inputId} className="flex min-h-11 cursor-pointer items-start gap-3 py-3">
                <input
                  id={inputId}
                  type="checkbox"
                  checked={selected.has(field)}
                  onChange={() => toggle(field)}
                  className="mt-0.5 size-5 shrink-0"
                />
                <span className="min-w-0 flex-1 break-words">
                  <span className="block text-caption font-bold text-ink">
                    {fieldLabels[field] ?? field}
                  </span>
                  <span className="block text-caption text-ink-soft">
                    Now: {formatValue(field, currentValues[field], currency)}
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-ground-deep px-2.5 py-0.5 text-caption font-bold text-ink-soft">
                      Suggested
                    </span>
                    <span className="num text-body font-bold text-ink">
                      {formatValue(field, updates[field], currency)}
                    </span>
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>

      {error ? <Notice variant="danger">Could not apply the updates: {error}</Notice> : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onDismiss} disabled={applying}>
          Dismiss
        </Button>
        <Button size="sm" onClick={handleApply} disabled={selected.size === 0} loading={applying}>
          {applying ? 'Applying…' : `Apply ${selected.size} selected`}
        </Button>
      </div>
    </section>
  )
}
