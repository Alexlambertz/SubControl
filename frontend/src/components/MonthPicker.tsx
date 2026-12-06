/**
 * MonthPicker — compact popover that lets the user pick a YYYY-MM value.
 *
 * Shows a year with 12 month buttons in a 4×3 grid plus prev/next year
 * navigation. Clicking outside closes the popover.
 */

import { useState, useRef, useEffect, useId } from 'react'
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react'

interface Props {
  value: string          // "YYYY-MM"
  onChange: (value: string) => void
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export default function MonthPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverId = useId()

  const [year, month] = value.split('-').map(Number)
  const [pickerYear, setPickerYear] = useState(year)
  const [syncedYear, setSyncedYear] = useState(year)

  // Sync picker year when value changes externally
  if (year !== syncedYear) {
    setSyncedYear(year)
    setPickerYear(year)
  }

  // Close on outside click
  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const select = (m: number) => {
    onChange(`${pickerYear}-${String(m).padStart(2, '0')}`)
    setOpen(false)
    triggerRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
  }

  const label = `${MONTHS[month - 1]} ${year}`

  return (
    <div ref={ref} className="relative" onKeyDown={handleKeyDown}>
      {/* Trigger button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        className="flex items-center gap-2 border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white hover:bg-gray-50 transition"
      >
        <Calendar size={15} className="text-gray-500" aria-hidden="true" />
        {label}
      </button>

      {/* Popover */}
      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Choose month"
          className="absolute z-20 mt-1 left-0 bg-white border border-gray-200 rounded-xl shadow-lg p-3 w-52"
        >
          {/* Year navigation */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setPickerYear((y) => y - 1)}
              aria-label={`Previous year (${pickerYear - 1})`}
              className="p-2 hover:bg-gray-100 rounded transition"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold text-gray-700">{pickerYear}</span>
            <button
              type="button"
              onClick={() => setPickerYear((y) => y + 1)}
              aria-label={`Next year (${pickerYear + 1})`}
              className="p-2 hover:bg-gray-100 rounded transition"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>

          {/* Month grid */}
          <div className="grid grid-cols-4 gap-1">
            {MONTHS.map((name, i) => {
              const m = i + 1
              const isSelected = pickerYear === year && m === month
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => select(m)}
                  aria-pressed={isSelected}
                  className={`text-xs py-2 rounded-lg transition ${
                    isSelected
                      ? 'bg-blue-600 text-white font-medium'
                      : 'hover:bg-gray-100 text-gray-700'
                  }`}
                >
                  {name}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
