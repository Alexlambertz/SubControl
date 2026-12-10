/**
 * MonthPicker: pick a "YYYY-MM" value from a sheet (bottom sheet on phone, dialog from 768px).
 * Also home of the small month helpers the Home screen shares.
 */

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import clsx from 'clsx'
import Button from './Button'
import Icon from './Icon'
import IconButton from './IconButton'
import Sheet from './Sheet'

const pad = (n: number) => String(n).padStart(2, '0')

// eslint-disable-next-line react-refresh/only-export-components
export function currentMonth(today = new Date()): string {
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}`
}

// eslint-disable-next-line react-refresh/only-export-components
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  return currentMonth(new Date(y, m - 1 + by, 1))
}

const FORMATS = {
  /** December */
  name: { month: 'long' },
  /** December 2026 */
  long: { month: 'long', year: 'numeric' },
  /** Dec 2026 */
  short: { month: 'short', year: 'numeric' },
  /** Dec */
  abbr: { month: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>

// eslint-disable-next-line react-refresh/only-export-components
export function formatMonth(month: string, style: keyof typeof FORMATS): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', FORMATS[style])
}

interface Props {
  value: string
  onChange: (value: string) => void
  onClose: () => void
}

export default function MonthPicker({ value, onChange, onClose }: Props) {
  const [year, setYear] = useState(() => Number(value.slice(0, 4)))

  const select = (month: string) => {
    onChange(month)
    onClose()
  }

  return (
    <Sheet title="Choose month" onClose={onClose} widthClass="md:max-w-sm">
      <div className="flex items-center justify-between">
        <IconButton aria-label={`Previous year (${year - 1})`} onClick={() => setYear(year - 1)}>
          <Icon icon={ChevronLeft} />
        </IconButton>
        <span aria-live="polite" className="num text-lead font-extrabold">
          {year}
        </span>
        <IconButton aria-label={`Next year (${year + 1})`} onClick={() => setYear(year + 1)}>
          <Icon icon={ChevronRight} />
        </IconButton>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => {
          const month = `${year}-${pad(i + 1)}`
          const selected = month === value
          return (
            <button
              key={month}
              type="button"
              aria-pressed={selected}
              aria-label={formatMonth(month, 'long')}
              data-autofocus={selected || undefined}
              onClick={() => select(month)}
              className={clsx(
                'min-h-12 rounded-full text-body font-bold transition-colors',
                selected
                  ? 'bg-action-soft text-action-text'
                  : 'text-ink hover:bg-ground-deep',
              )}
            >
              {formatMonth(month, 'abbr')}
            </button>
          )
        })}
      </div>
      <Button variant="ghost" fullWidth className="mt-3" onClick={() => select(currentMonth())}>
        Go to this month
      </Button>
    </Sheet>
  )
}
