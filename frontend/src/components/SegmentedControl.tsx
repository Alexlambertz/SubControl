/** One segmented control (replaces three ad-hoc variants). Buttons use aria-pressed. */

import clsx from 'clsx'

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
  className,
}: Props<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('inline-flex rounded-full bg-ground-deep p-1', className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'min-h-10 rounded-full px-4 text-body font-bold transition-[background-color,color,box-shadow] duration-(--duration-press) ease-out-quart pointer-coarse:min-h-11',
            o.value === value
              ? 'bg-surface text-ink shadow-card'
              : 'text-ink-soft hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
