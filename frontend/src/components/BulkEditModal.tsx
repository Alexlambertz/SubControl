/**
 * Generic bulk-edit modal: the caller supplies a field config, the user
 * checks which field(s) to overwrite and enters one value per checked
 * field, and on submit only the checked fields are sent — applied
 * identically to every record passed in by the caller.
 */

import { useId, useState } from 'react'
import { Eraser } from 'lucide-react'
import Modal from './Modal'
import DateField from './DateField'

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
  fields: BulkEditField[]
  onApply: (update: Record<string, UpdateValue>) => Promise<void>
  onCancel: () => void
}

const INPUT_CLS =
  'w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-gray-50 disabled:text-gray-500'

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
  const inputId = useId()
  const isNullable = field.nullable !== false
  const editable = isChecked && !isCleared
  const placeholder = isCleared ? 'Will be cleared' : isChecked ? undefined : 'Check to edit'

  const clearButton =
    isChecked && isNullable ? (
      <ClearButton isCleared={isCleared} label={field.label} onClick={onToggleCleared} />
    ) : null

  let body
  if (field.type === 'date') {
    body = (
      <>
        {clearButton && <div className="flex justify-end mb-0.5">{clearButton}</div>}
        <fieldset disabled={!editable} className="contents">
          <DateField label={field.label} value={value} onChange={onValueChange} />
        </fieldset>
      </>
    )
  } else {
    const label = (
      <div className="flex items-center justify-between gap-2 mb-0.5">
        <label htmlFor={inputId} className="text-xs font-medium text-gray-500">
          {field.label}
        </label>
        {clearButton}
      </div>
    )
    body =
      field.type === 'select' ? (
        <>
          {label}
          <select
            id={inputId}
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
            disabled={!editable}
            className={INPUT_CLS}
          >
            <option value="">—</option>
            {field.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </>
      ) : (
        <>
          {label}
          <input
            id={inputId}
            type={field.type === 'number' ? 'number' : 'text'}
            step={field.type === 'number' ? field.step : undefined}
            min={field.type === 'number' ? field.min : undefined}
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
            disabled={!editable}
            className={INPUT_CLS}
            placeholder={placeholder}
          />
        </>
      )
  }

  return (
    <div className="flex items-start gap-3">
      <input
        type="checkbox"
        checked={isChecked}
        onChange={onToggle}
        aria-label={`Change ${field.label}`}
        className="mt-1 shrink-0"
      />
      <div className="flex-1 min-w-0">{body}</div>
    </div>
  )
}

function ClearButton({
  isCleared,
  label,
  onClick,
}: {
  isCleared: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isCleared}
      aria-label={`Clear ${label} on all selected`}
      title="Clear this field on all selected records"
      className={`flex items-center gap-1 text-xs px-1.5 py-0.5 rounded transition ${
        isCleared ? 'bg-red-50 text-red-700' : 'text-gray-600 hover:text-red-700 hover:bg-red-50'
      }`}
    >
      <Eraser size={11} aria-hidden="true" />
      {isCleared ? 'Clearing' : 'Clear'}
    </button>
  )
}

export default function BulkEditModal({
  count,
  excludedCount = 0,
  fields,
  onApply,
  onCancel,
}: Props) {
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [values, setValues] = useState<Record<string, string>>({})
  const [cleared, setCleared] = useState<Set<string>>(new Set())
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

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
    return raw
  }

  const checkedFields = fields.filter((f) => checked.has(f.key))
  const summary = checkedFields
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
      setError(e instanceof Error ? e.message : 'Bulk update failed')
    } finally {
      setApplying(false)
    }
  }

  return (
    <Modal
      title={`Edit ${count} selected`}
      onClose={onCancel}
      dirty={checked.size > 0}
      busy={applying}
      widthClass="max-w-md"
    >
      <div className="px-6 pb-6 pt-2">
        <p className="text-xs text-gray-500 mb-4">
          Check a field to overwrite it on all {count} selected records.
        </p>

        {excludedCount > 0 && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
            {excludedCount} selected {excludedCount === 1 ? 'record is' : 'records are'} hidden by the
            current filters and will not change.
          </p>
        )}

        <div className="space-y-3">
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
          <p className="text-sm text-gray-700 bg-gray-50 rounded-lg px-3 py-2 mt-5">
            Sets {summary} on {count} {count === 1 ? 'record' : 'records'}. Existing values are overwritten.
          </p>
        )}

        {error && (
          <p role="alert" className="text-sm text-red-700 mt-4">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 mt-6">
          <button
            type="button"
            onClick={onCancel}
            disabled={applying}
            className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={applying || checked.size === 0}
            className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {applying ? 'Applying…' : `Apply to ${count}`}
          </button>
        </div>
      </div>
    </Modal>
  )
}
