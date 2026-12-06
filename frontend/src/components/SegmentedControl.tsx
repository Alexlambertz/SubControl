/** One segmented control (replaces three ad-hoc variants). Buttons use aria-pressed. */

interface Option<T extends string> {
  value: T
  label: string
}

interface Props<T extends string> {
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  /** Accessible name of the group. */
  label: string
  className?: string
}

export default function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  className = '',
}: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex rounded-lg bg-gray-100 p-1 ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 text-sm rounded-md font-medium transition ${
            o.value === value
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
