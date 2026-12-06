/**
 * Segmented DD / MM / YYYY date input with auto-advance and clear.
 * Shared between SubscriptionForm, InsuranceForm and AiDocumentImportPanel.
 *
 * `value` is the source of truth. While the user types, a partial entry is
 * kept locally and the parent value is left untouched; the parent is only
 * updated once the date is complete and valid (or cleared on purpose).
 */

import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { X } from 'lucide-react'

interface DateFieldProps {
  label: ReactNode
  value: string          // ISO "YYYY-MM-DD" or ""
  onChange: (v: string) => void
  /** Base id for the generated element ids; defaults to a unique id. */
  id?: string
  /** Helper text shown under the field. */
  hint?: string
  /** Reports whether the current entry is complete and valid. */
  onValidityChange?: (valid: boolean) => void
}

interface Parts {
  dd: string
  mm: string
  yyyy: string
}

const EMPTY: Parts = { dd: '', mm: '', yyyy: '' }
const MIN_YEAR = 1900
const MAX_YEAR = 2100

/** Splits an ISO date string into display parts; blank when not ISO-shaped. */
function splitIso(iso: string): Parts {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return EMPTY
  const [yyyy, mm, dd] = iso.split('-')
  return { dd, mm, yyyy }
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/**
 * ISO date for complete, valid parts; "" when every part is empty;
 * null when the entry is partial or not a real calendar date.
 */
function toIso(p: Parts): string | null {
  if (!p.dd && !p.mm && !p.yyyy) return ''
  if (p.dd.length !== 2 || p.mm.length !== 2 || p.yyyy.length !== 4) return null
  const day = Number(p.dd)
  const month = Number(p.mm)
  const year = Number(p.yyyy)
  if (year < MIN_YEAR || year > MAX_YEAR) return null
  if (month < 1 || month > 12) return null
  if (day < 1 || day > daysInMonth(year, month)) return null
  return `${p.yyyy}-${p.mm}-${p.dd}`
}

const SEG =
  'min-w-0 text-center border-0 outline-none bg-transparent text-sm text-gray-900 placeholder-gray-500 focus:text-blue-600'

export default function DateField({
  label,
  value,
  onChange,
  id,
  hint,
  onValidityChange,
}: DateFieldProps) {
  const generatedId = useId()
  const baseId = id ?? generatedId
  const labelId = `${baseId}-label`
  const hintId = `${baseId}-hint`
  const errorId = `${baseId}-error`

  // Keep the parts together with the parent value they were derived from.
  // When the parent value changes on its own (e.g. a suggestion was applied),
  // the parts are re-derived from it during render.
  const [state, setState] = useState(() => ({ base: value, parts: splitIso(value) }))
  let current = state
  if (state.base !== value) {
    current = { base: value, parts: splitIso(value) }
    setState(current)
  }
  const { parts } = current

  const dayRef = useRef<HTMLInputElement>(null)
  const monthRef = useRef<HTMLInputElement>(null)
  const yearRef = useRef<HTMLInputElement>(null)

  const complete = toIso(parts)
  const valid = complete !== null
  const hasEntry = parts.dd !== '' || parts.mm !== '' || parts.yyyy !== ''

  useEffect(() => {
    onValidityChange?.(valid)
  }, [valid, onValidityChange])

  const update = (next: Parts) => {
    const iso = toIso(next)
    let base = current.base
    if (iso !== null && iso !== value) {
      onChange(iso)
      base = iso
    }
    setState({ base, parts: next })
  }

  const describedBy = [hint ? hintId : null, !valid ? errorId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className="min-w-0">
      <span id={labelId} className="block text-sm font-medium text-gray-700 mb-1">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        className="flex items-center gap-1.5"
      >
        <div
          className={`flex-1 min-w-0 flex items-center gap-1 border rounded-lg px-2 py-2 bg-white focus-within:ring-2 focus-within:ring-blue-500 ${
            valid ? 'border-gray-200' : 'border-red-500'
          }`}
        >
          <input
            id={`${baseId}-day`}
            ref={dayRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            placeholder="DD"
            aria-label="Day"
            aria-invalid={!valid || undefined}
            value={parts.dd}
            className={`${SEG} w-8`}
            onChange={(e) => {
              const dd = e.target.value.replace(/\D/g, '').slice(0, 2)
              update({ ...parts, dd })
              if (dd.length === 2) monthRef.current?.focus()
            }}
          />
          <span aria-hidden="true" className="text-gray-500 select-none">.</span>
          <input
            id={`${baseId}-month`}
            ref={monthRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            placeholder="MM"
            aria-label="Month"
            value={parts.mm}
            className={`${SEG} w-8`}
            onChange={(e) => {
              const mm = e.target.value.replace(/\D/g, '').slice(0, 2)
              update({ ...parts, mm })
              if (mm.length === 2) yearRef.current?.focus()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && parts.mm === '' && e.currentTarget.selectionStart === 0) {
                e.preventDefault()
                dayRef.current?.focus()
              }
            }}
          />
          <span aria-hidden="true" className="text-gray-500 select-none">.</span>
          <input
            id={`${baseId}-year`}
            ref={yearRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            placeholder="YYYY"
            aria-label="Year"
            value={parts.yyyy}
            className={`${SEG} w-12`}
            onChange={(e) => {
              const yyyy = e.target.value.replace(/\D/g, '').slice(0, 4)
              update({ ...parts, yyyy })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && parts.yyyy === '' && e.currentTarget.selectionStart === 0) {
                e.preventDefault()
                monthRef.current?.focus()
              }
            }}
          />
        </div>

        {hasEntry ? (
          <button
            type="button"
            onClick={() => update(EMPTY)}
            aria-label="Clear date"
            className="shrink-0 p-2.5 -mr-1 text-gray-500 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
          >
            <X size={16} aria-hidden="true" />
          </button>
        ) : (
          <span aria-hidden="true" className="shrink-0 w-9" />
        )}
      </div>
      {hint ? (
        <p id={hintId} className="mt-1 text-xs text-gray-500">
          {hint}
        </p>
      ) : null}
      {!valid ? (
        <p id={errorId} className="mt-1 text-xs text-red-700">
          Enter a valid date as DD.MM.YYYY.
        </p>
      ) : null}
    </div>
  )
}
