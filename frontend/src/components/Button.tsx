import type { ComponentProps } from 'react'
import clsx from 'clsx'
import { Loader2 } from 'lucide-react'
import Icon from './Icon'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './buttonClasses'

type Props = ComponentProps<'button'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
}

export default function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(buttonClasses(variant, size), fullWidth && 'w-full', className)}
      {...rest}
    >
      {loading ? <Icon icon={Loader2} className="animate-spin" /> : null}
      {children}
    </button>
  )
}
