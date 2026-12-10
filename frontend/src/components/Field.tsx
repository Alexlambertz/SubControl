import { useId, type ComponentProps } from 'react'
import clsx from 'clsx'
import { AlertCircle, ChevronDown } from 'lucide-react'
import Icon from './Icon'

interface Common {
  label: string
  helper?: string
  error?: string | null
  hideLabel?: boolean
  className?: string
}

type InputProps = Common & { as?: 'input' } & Omit<ComponentProps<'input'>, 'className'>
type SelectProps = Common & { as: 'select' } & Omit<ComponentProps<'select'>, 'className'>
type TextAreaProps = Common & { as: 'textarea' } & Omit<ComponentProps<'textarea'>, 'className'>

export const fieldControlClass =
  'block w-full rounded-field border-[1.5px] border-field-border bg-surface px-4 text-body font-medium text-ink ' +
  'placeholder:text-ink-muted transition-colors duration-(--duration-press) ' +
  'disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger'

export default function Field(props: InputProps | SelectProps | TextAreaProps) {
  const { label, helper, error, hideLabel = false, className, as = 'input', ...rest } = props
  const uid = useId()
  const id = (rest as { id?: string }).id ?? uid
  const helperId = helper ? `${id}-helper` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined
  const shared = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy,
  }

  let control
  if (as === 'select') {
    control = (
      <div className="relative">
        <select
          {...(rest as ComponentProps<'select'>)}
          {...shared}
          className={clsx(fieldControlClass, 'min-h-12 appearance-none pr-11')}
        />
        <Icon
          icon={ChevronDown}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink-soft"
        />
      </div>
    )
  } else if (as === 'textarea') {
    control = (
      <textarea
        rows={4}
        {...(rest as ComponentProps<'textarea'>)}
        {...shared}
        className={clsx(fieldControlClass, 'min-h-24 py-3')}
      />
    )
  } else {
    control = (
      <input
        {...(rest as ComponentProps<'input'>)}
        {...shared}
        className={clsx(fieldControlClass, 'min-h-12')}
      />
    )
  }

  return (
    <div className={className}>
      <label
        htmlFor={id}
        className={clsx('mb-1.5 block text-caption font-bold text-ink', hideLabel && 'sr-only')}
      >
        {label}
      </label>
      {control}
      {helper ? (
        <p id={helperId} className="mt-1.5 text-caption text-ink-soft">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1.5 flex items-start gap-1.5 text-caption font-bold text-danger">
          <Icon icon={AlertCircle} className="mt-px shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  )
}
