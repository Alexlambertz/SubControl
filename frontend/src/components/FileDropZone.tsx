/**
 * Keyboard- and screen-reader-operable file drop zone.
 *
 * A real <label> wraps a visually hidden <input type="file">, so Tab focuses
 * it, Enter/Space opens the picker, and drag-and-drop still works.
 */

import { useId, useState, type ReactNode } from 'react'
import { Upload } from 'lucide-react'

interface Props {
  onFiles: (files: File[]) => void
  accept?: string
  multiple?: boolean
  disabled?: boolean
  /** Main instruction, e.g. "Drop a CSV file or click to choose". */
  label: ReactNode
  /** Secondary hint, e.g. accepted formats and size limit. */
  hint?: ReactNode
  /** Accessible name for the input. */
  ariaLabel: string
  className?: string
}

export default function FileDropZone({
  onFiles,
  accept,
  multiple = false,
  disabled = false,
  label,
  hint,
  ariaLabel,
  className = '',
}: Props) {
  const id = useId()
  const [over, setOver] = useState(false)

  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        if (disabled) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (disabled) return
        const files = Array.from(e.dataTransfer.files)
        if (files.length) onFiles(multiple ? files : files.slice(0, 1))
      }}
      className={`relative flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center cursor-pointer transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-600 ${
        over ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
    >
      <Upload size={22} className="text-gray-500" aria-hidden="true" />
      <span className="text-sm font-medium text-gray-700">{label}</span>
      {hint ? <span className="text-xs text-gray-500">{hint}</span> : null}
      <input
        id={id}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length) onFiles(files)
          e.target.value = ''
        }}
      />
    </label>
  )
}
