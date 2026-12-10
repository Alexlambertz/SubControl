import clsx from 'clsx'

export type MoneySize = 'body' | 'lead' | 'total'

interface Props {
  amount: number
  currency?: string
  /** Omit to inherit the surrounding type size. */
  size?: MoneySize
  className?: string
}

const SIZE: Record<MoneySize, string> = {
  body: 'text-body font-bold',
  lead: 'text-lead font-extrabold',
  total: 'text-total font-extrabold leading-none',
}

const formatters = new Map<string, Intl.NumberFormat>()

function formatMoney(amount: number, currency: string): string {
  let f = formatters.get(currency)
  if (!f) {
    f = new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
    formatters.set(currency, f)
  }
  return f.format(amount)
}

export default function Money({ amount, currency = 'EUR', size, className }: Props) {
  return (
    <span data-money className={clsx('num whitespace-nowrap', size && SIZE[size], className)}>
      {formatMoney(amount, currency)}
    </span>
  )
}
