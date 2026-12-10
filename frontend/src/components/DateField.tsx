/**
 * Segmented DD / MM / YYYY date input with auto-advance and clear.
 * Shared between ContractForm, BulkEditModal and AiDocumentImportPanel.
 *
 * `value` is the source of truth. While the user types, a partial entry is
 * kept locally and the parent value is left untouched; the parent is only
 * updated once the date is complete and valid (or cleared on purpose).
 */

import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, X } from 'lucide-react'
import clsx from 'clsx'
import Icon from './Icon'
import IconButton from './IconButton'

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
  'h-11 min-w-0 rounded-lg border-0 bg-transparent text-center text-body font-medium tabular-nums text-ink outline-none! placeholder:text-ink-muted focus:bg-ground-deep'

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
      <span id={labelId} className="mb-1.5 block text-caption font-bold text-ink">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        className={clsx(
          'flex min-h-12 min-w-0 items-center gap-1 rounded-field border-[1.5px] bg-surface pl-2 pr-0.5',
          'focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus',
          valid ? 'border-field-border' : 'border-danger',
        )}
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
          className={`${SEG} w-8 pointer-coarse:w-11`}
          onChange={(e) => {
            const dd = e.target.value.replace(/\D/g, '').slice(0, 2)
            update({ ...parts, dd })
            if (dd.length === 2) monthRef.current?.focus()
          }}
        />
        <span aria-hidden="true" className="select-none text-ink-muted">.</span>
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
          className={`${SEG} w-8 pointer-coarse:w-11`}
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
        <span aria-hidden="true" className="select-none text-ink-muted">.</span>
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

        {hasEntry ? (
          <IconButton onClick={() => update(EMPTY)} aria-label="Clear date" className="ml-auto">
            <Icon icon={X} />
          </IconButton>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-caption text-ink-soft">
          {hint}
        </p>
      ) : null}
      {!valid ? (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-caption font-bold text-danger">
          <Icon icon={AlertCircle} className="mt-px shrink-0" />
          <span>Enter a valid date as DD.MM.YYYY.</span>
        </p>
      ) : null}
    </div>
  )
}
