/**
 * One due charge: day numeral and weekday in an aligned column, logo, name, owner (or
 * identity dot) with category, amount. The name is a button stretched over the whole
 * row; it opens the contract.
 */

import clsx from 'clsx'
import { OwnerChip } from './Chip'
import Money from './Money'
import ProviderLogo from './ProviderLogo'
import { INTERVAL_LABELS, type SubscriptionSummaryItem } from '../types'

interface Props {
  item: SubscriptionSummaryItem
  /** Identity colour of the item's bucket. */
  color: string
  /** Shown when more than one bucket is in view, so the dot is never the only cue. */
  bucketName?: string
  onOpen: () => void
}

function describe(item: SubscriptionSummaryItem): string {
  const category =
    item.kind === 'insurance' && item.category === 'Uncategorized' ? 'Insurance' : item.category
  if (item.recurring_interval === 'monthly') return category
  const interval = INTERVAL_LABELS[item.recurring_interval] ?? item.recurring_interval
  return `${category}, ${interval.toLowerCase()}`
}

export default function ComingUpRow({ item, color, bucketName, onOpen }: Props) {
  const due = item.due_date ? new Date(`${item.due_date}T00:00:00`) : null

  return (
    <div className="relative flex items-center gap-3 rounded-field px-2 py-3 text-ink transition-colors hover:bg-ground-deep has-[button:focus-visible]:bg-ground-deep sm:gap-4 sm:px-3">
      <span className="num flex w-11 shrink-0 flex-col items-center leading-none">
        {due ? (
          <>
            <span aria-hidden="true" className="text-title font-extrabold">
              {String(due.getDate()).padStart(2, '0')}
            </span>
            <span aria-hidden="true" className="mt-1 text-caption font-bold uppercase text-ink-muted">
              {due.toLocaleDateString('en-US', { weekday: 'short' })}
            </span>
            <span className="sr-only">
              {due.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}:{' '}
            </span>
          </>
        ) : null}
      </span>
      {/* Hidden on the narrowest phones, where the name needs the width. */}
      <ProviderLogo name={item.name} imageUrl={item.image_url} className="max-[359px]:hidden" />
      <span className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="block max-w-full cursor-pointer text-left text-body font-bold text-ink after:absolute after:inset-0"
        >
          <span className="block truncate">{item.name}</span>
        </button>
        {/* A chip may push the category to a second line; the dot stays beside its text. */}
        <span
          className={clsx(
            'mt-0.5 flex min-w-0 items-center gap-x-2 gap-y-1 text-body text-ink-muted',
            item.owner_name && 'flex-wrap',
          )}
        >
          {item.owner_name ? (
            <OwnerChip name={item.owner_name} color={color} />
          ) : (
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: color }}
            />
          )}
          <span className="min-w-0 truncate">
            {bucketName ? `${bucketName} · ` : ''}
            {describe(item)}
          </span>
        </span>
      </span>
      <Money amount={item.monthly_amount} currency={item.currency} size="lead" className="shrink-0" />
    </div>
  )
}
