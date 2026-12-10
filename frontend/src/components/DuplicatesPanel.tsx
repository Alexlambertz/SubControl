/**
 * DuplicatesPanel — shows groups of potential duplicate subscriptions.
 *
 * Per entry:
 *   Not a duplicate — marks as intentional (excluded from future detection).
 *   Delete          — triggers the parent's delete-confirm flow.
 *
 * For 2-entry groups an auto-resolve shortcut is available under the group
 * that picks the winner by strategy and hands the loser to the parent.
 * A top section batch-resolves every 2-entry group.
 */

import { Trash2 } from 'lucide-react'
import type { Subscription } from '../types'
import { INTERVAL_LABELS } from '../types'
import type { ResolveStrategy } from '../utils/duplicates'
import Button from './Button'
import Icon from './Icon'
import IconButton from './IconButton'
import Money from './Money'

export interface DuplicateGroup {
  /** Bucket id plus normalised (lowercase + trimmed) subscription name */
  key: string
  subscriptions: Subscription[]
}

interface Props {
  groups: DuplicateGroup[]
  /** Marks the subscription as intentional (excluded from duplicate detection). */
  onMarkUnique: (sub: Subscription) => void
  /** Per-group auto-resolve: parent should confirm-then-delete the loser. */
  onAutoResolveGroup: (group: DuplicateGroup, strategy: ResolveStrategy) => void
  /** Global auto-resolve: parent computes all losers and batch-confirms. */
  onAutoResolveAll: (strategy: ResolveStrategy) => void
  onDelete: (sub: Subscription) => void
  /** Set when several buckets are listed together. */
  bucketName?: (id: string) => string | undefined
}

const STRATEGY_LABELS: Record<ResolveStrategy, string> = {
  newer: 'Keep newest',
  pricier: 'Keep priciest',
}

const STRATEGIES: ResolveStrategy[] = ['newer', 'pricier']

function addedOn(sub: Subscription): string {
  return new Date(sub.created_at.replace(' ', 'T')).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export default function DuplicatesPanel({
  groups,
  onMarkUnique,
  onAutoResolveGroup,
  onAutoResolveAll,
  onDelete,
  bucketName,
}: Props) {
  if (groups.length === 0) return null

  const pairs = groups.filter((g) => g.subscriptions.length === 2)
  const skipped = groups.length - pairs.length

  return (
    <div className="divide-y divide-hairline">
      {pairs.length > 1 && (
        <div className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body text-ink-soft">All {pairs.length} pairs:</span>
            {STRATEGIES.map((s) => (
              <Button key={s} variant="secondary" size="sm" onClick={() => onAutoResolveAll(s)}>
                {STRATEGY_LABELS[s]} in each
              </Button>
            ))}
          </div>
          {skipped > 0 && (
            <p className="mt-2 text-caption text-ink-soft">
              {skipped} group{skipped !== 1 ? 's' : ''} with three or more entries{' '}
              {skipped !== 1 ? 'are' : 'is'} not included. Resolve {skipped !== 1 ? 'them' : 'it'} one
              by one.
            </p>
          )}
        </div>
      )}

      {groups.map((group) => {
        const name = group.subscriptions[0].name
        const bucket = bucketName?.(group.subscriptions[0].bucket_id)
        return (
          <section key={group.key} aria-label={name} className="py-3">
            <h3 className="text-body font-extrabold text-ink">
              {name}
              <span className="font-medium text-ink-soft">
                , {group.subscriptions.length} entries{bucket ? ` in ${bucket}` : ''}
              </span>
            </h3>
            <ul>
              {group.subscriptions.map((sub) => (
                <li key={sub.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <div className="min-w-[11rem] flex-1">
                    <p className="text-body text-ink">
                      <Money amount={sub.amount} currency={sub.currency} className="font-extrabold" />{' '}
                      {INTERVAL_LABELS[sub.recurring_interval].toLowerCase()}
                    </p>
                    <p className="text-caption text-ink-muted">
                      {[sub.provider_name, sub.category_name, `added ${addedOn(sub)}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onMarkUnique(sub)}
                      aria-label={`Not a duplicate: ${sub.name}, added ${addedOn(sub)}`}
                    >
                      Not a duplicate
                    </Button>
                    <IconButton onClick={() => onDelete(sub)} aria-label={`Delete ${sub.name}`}>
                      <Icon icon={Trash2} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
            {group.subscriptions.length === 2 && (
              <div className="flex flex-wrap items-center gap-2">
                {STRATEGIES.map((s) => (
                  <Button
                    key={s}
                    variant="ghost"
                    size="sm"
                    aria-label={`${STRATEGY_LABELS[s]}: ${name}`}
                    onClick={() => onAutoResolveGroup(group, s)}
                  >
                    {STRATEGY_LABELS[s]}, delete the other
                  </Button>
                ))}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
