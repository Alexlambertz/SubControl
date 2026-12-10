import type { ComponentProps } from 'react'
import clsx from 'clsx'

type Props = Omit<ComponentProps<'button'>, 'aria-label'> & {
  'aria-label': string
  variant?: 'ghost' | 'secondary'
}

export default function IconButton({
  variant = 'ghost',
  type = 'button',
  className,
  children,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft',
        'transition-[transform,background-color] duration-(--duration-press) ease-out-quart',
        'active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'ghost'
          ? 'hover:bg-ground-deep hover:text-ink'
          : 'border-[1.5px] border-field-border bg-surface hover:bg-ground-deep hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
