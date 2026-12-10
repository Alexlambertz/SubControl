import clsx from 'clsx'

/** Bucket colour index 1..8, or any CSS colour / var() reference. */
export type ChipColor = number | string

function resolveColor(color: ChipColor | undefined): string {
  if (typeof color === 'number') {
    const i = ((Math.round(color) - 1) % 8 + 8) % 8 + 1
    return `var(--color-bucket-${i})`
  }
  return color ?? 'var(--color-ink-muted)'
}

interface Props {
  name: string
  color?: ChipColor
  className?: string
}

function Chip({ name, color, className, tinted }: Props & { tinted: boolean }) {
  const c = resolveColor(color)
  return (
    <span
      className={clsx(
        'inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-bold text-ink',
        !tinted && 'bg-ground-deep',
        className,
      )}
      style={tinted ? { backgroundColor: `color-mix(in srgb, ${c} 12%, transparent)` } : undefined}
    >
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: c }} />
      <span className="truncate">{name}</span>
    </span>
  )
}

export function BucketChip(props: Props) {
  return <Chip {...props} tinted />
}

export function OwnerChip(props: Props) {
  return <Chip {...props} tinted={false} />
}
