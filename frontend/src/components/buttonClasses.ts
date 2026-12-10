import clsx from 'clsx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'md' | 'sm'

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-action text-white hover:brightness-90',
  secondary:
    'bg-surface text-ink border-[1.5px] border-field-border hover:bg-ground-deep',
  ghost: 'bg-transparent text-action-text hover:bg-action-soft',
  danger: 'bg-danger text-surface hover:brightness-90',
}

const SIZE: Record<ButtonSize, string> = {
  md: 'min-h-12 px-6',
  sm: 'min-h-10 px-4',
}

/** The look of <Button>, for navigation that must stay a real link. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return clsx(
    'inline-flex items-center justify-center gap-2 rounded-full text-body font-bold',
    'transition-[transform,background-color,filter] duration-(--duration-press) ease-out-quart',
    'active:scale-[0.98] pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
    VARIANT[variant],
    SIZE[size],
  )
}
