/**
 * Generic bulk-edit sheet: the caller supplies a field config, the user
 * checks which field(s) to overwrite and enters one value per checked
 * field, and on submit only the checked fields are sent — applied
 * identically to every record passed in by the caller.
 *
 * If onApply throws, the sheet stays open with the reason and offers Retry;
 * the caller narrows `count` to the records that still need the change.
 */

import { useId, useState } from 'react'
import { Eraser } from 'lucide-react'
import clsx from 'clsx'
import Button from './Button'
import DateField from './DateField'
import Field from './Field'
import Notice from './Notice'
import Sheet from './Sheet'

export interface BulkEditField {
  key: string
  label: string
  type: 'text' | 'number' | 'date' | 'select'
  options?: { value: string; label: string }[]
  /** Set false for fields that must always hold a value (e.g. Name, Amount). */
  nullable?: boolean
  /** Number fields: input step and minimum value. */
  step?: string
  min?: number
}

type UpdateValue = string | number | null

interface Props {
  count: number
  /** Selected records that are hidden by the current filters and will not change. */
  excludedCount?: number
  /** Explains why some fields are not offered. */
  note?: string
  fields: BulkEditField[]
  onApply: (update: Record<string, UpdateValue>) => Promise<void>
  onCancel: () => void
}

interface FieldRowProps {
  field: BulkEditField
  isChecked: boolean
  isCleared: boolean
  value: string
  onToggle: () => void
  onToggleCleared: () => void
  onValueChange: (value: string) => void
}

function BulkFieldRow({
  field,
  isChecked,
  isCleared,
  value,
  onToggle,
  onToggleCleared,
  onValueChange,
}: FieldRowProps) {
  const checkboxId = useId()
  const editable = isChecked && !isCleared

  let input = null
  if (isChecked) {
    if (field.type === 'date') {
      input = (
        <fieldset disabled={!editable} className="contents">
          <DateField label={field.label} value={value} onChange={onValueChange} />
        </fieldset>
      )
    } else if (field.type === 'select') {
      input = (
        <Field
          as="select"
          label={field.label}
          hideLabel
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          disabled={!editable}
        >
          <option value="">Choose…</option>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Field>
      )
    } else {
      input = (
        <Field
          label={field.label}
          hideLabel
          type={field.type === 'number' ? 'number' : 'text'}
          step={field.type === 'number' ? field.step : undefined}
          min={field.type === 'number' ? field.min : undefined}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          disabled={!editable}
          placeholder={isCleared ? 'Will be cleared' : undefined}
        />
      )
    }
  }

  return (
    <div className="py-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label htmlFor={checkboxId} className="flex min-h-11 flex-1 items-center gap-3 text-body font-bold text-ink">
          <input
            id={checkboxId}
            type="checkbox"
            checked={isChecked}
            onChange={onToggle}
            aria-label={`Change ${field.label}`}
            className="size-5 shrink-0"
          />
          {field.label}
        </label>
        {isChecked && field.nullable !== false ? (
          <button
            type="button"
            onClick={onToggleCleared}
            aria-pressed={isCleared}
            aria-label={`Clear ${field.label} on all selected`}
            className={clsx(
              'inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-caption font-bold pointer-coarse:min-h-11',
              isCleared ? 'bg-danger-soft text-danger' : 'text-action-text hover:bg-action-soft',
            )}
          >
            <Eraser size={16} strokeWidth={1.75} aria-hidden="true" />
            {isCleared ? 'Clearing' : 'Clear'}
          </button>
        ) : null}
      </div>
      {input ? <div className="pb-1 pl-8">{input}</div> : null}
    </div>
  )
}

export default function BulkEditModal({
  count,
  excludedCount = 0,
  note,
  fields,
  onApply,
  onCancel,
}: Props) {
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [values, setValues] = useState<Record<string, string>>({})
  const [cleared, setCleared] = useState<Set<string>>(new Set())
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState(false)

  const toggle = (key: string) => {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const setValue = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }))
    // Typing a value cancels a pending "clear" for this field.
    setCleared((prev) => {
      if (!prev.has(key)) return prev
      const next = new Set(prev)
      next.delete(key)
      return next
    })
  }

  const toggleCleared = (key: string) => {
    setCleared((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
    setValues((prev) => ({ ...prev, [key]: '' }))
  }

  const displayValue = (field: BulkEditField): string => {
    if (cleared.has(field.key)) return 'empty'
    const raw = values[field.key] ?? ''
    if (raw === '') return 'a value not yet entered'
    if (field.type === 'select') {
      return field.options?.find((o) => o.value === raw)?.label ?? raw
    }
    if (field.type === 'date') return raw.split('-').reverse().join('.')
    return raw
  }

  const summary = fields
    .filter((f) => checked.has(f.key))
    .map((f) => `${f.label} to ${displayValue(f)}`)
    .join('; ')

  const handleApply = async () => {
    setError('')
    const update: Record<string, UpdateValue> = {}
    for (const field of fields) {
      if (!checked.has(field.key)) continue
      if (cleared.has(field.key)) {
        update[field.key] = null
        continue
      }
      const raw = values[field.key] ?? ''
      if (field.type === 'number') {
        const n = parseFloat(raw)
        if (Number.isNaN(n) || (field.min !== undefined && n < field.min)) {
          setError(
            field.min !== undefined
              ? `Enter a number of at least ${field.min} for "${field.label}"`
              : `Enter a valid number for "${field.label}"`,
          )
          return
        }
        update[field.key] = n
      } else {
        if (raw === '') {
          setError(
            field.nullable === false
              ? `Enter a value for "${field.label}"`
              : `Enter a value for "${field.label}", or use Clear`,
          )
          return
        }
        update[field.key] = raw
      }
    }
    if (Object.keys(update).length === 0) {
      setError('Check at least one field to apply')
      return
    }
    setApplying(true)
    try {
      await onApply(update)
    } catch (e) {
      setFailed(true)
      setError(e instanceof Error ? e.message : 'Couldn’t update the contracts. Try again.')
    } finally {
      setApplying(false)
    }
  }

  return (
    <Sheet
      title={`Edit ${count} selected`}
      onClose={onCancel}
      dirty={checked.size > 0}
      busy={applying}
      widthClass="md:max-w-md"
    >
      <p className="mb-3 text-body text-ink-soft">
        Check a field to overwrite it on all {count} selected contracts.
      </p>

      {note ? <Notice variant="info" className="mb-3">{note}</Notice> : null}

      {excludedCount > 0 && (
        <Notice variant="warning" className="mb-3">
          {excludedCount} selected {excludedCount === 1 ? 'contract is' : 'contracts are'} hidden by the
          current filters and will not change.
        </Notice>
      )}

      <div className="divide-y divide-hairline">
        {fields.map((field) => (
          <BulkFieldRow
            key={field.key}
            field={field}
            isChecked={checked.has(field.key)}
            isCleared={cleared.has(field.key)}
            value={values[field.key] ?? ''}
            onToggle={() => toggle(field.key)}
            onToggleCleared={() => toggleCleared(field.key)}
            onValueChange={(v) => setValue(field.key, v)}
          />
        ))}
      </div>

      {summary && (
        <p className="mt-4 rounded-field bg-ground-deep px-4 py-3 text-body text-ink">
          Sets {summary} on {count} {count === 1 ? 'contract' : 'contracts'}. Existing values are overwritten.
        </p>
      )}

      {error && (
        <Notice variant="danger" className="mt-4">
          {error}
        </Notice>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={onCancel} disabled={applying}>
          Cancel
        </Button>
        <Button onClick={() => void handleApply()} loading={applying} disabled={checked.size === 0}>
          {applying ? 'Applying…' : failed ? `Retry ${count}` : `Apply to ${count}`}
        </Button>
      </div>
    </Sheet>
  )
}
