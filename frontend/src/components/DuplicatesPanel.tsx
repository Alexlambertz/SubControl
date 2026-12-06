/**
 * DuplicatesPanel — shows groups of potential duplicate subscriptions.
 *
 * Per entry:
 *   Keep   — marks as intentional (excluded from future detection).
 *   Delete — triggers the parent's delete-confirm flow.
 *
 * For 2-entry groups an auto-resolve shortcut is available in the group
 * header that picks the winner by strategy and hands the loser to the parent.
 * A top section batch-resolves every 2-entry group.
 */

import { CheckCircle, Trash2, Zap } from 'lucide-react'
import type { Subscription } from '../types'
import type { ResolveStrategy } from '../utils/duplicates'
import ProviderLogo from './ProviderLogo'
import CurrencyDisplay from './CurrencyDisplay'
import IntervalBadge from './IntervalBadge'

export interface DuplicateGroup {
  /** Normalised (lowercase + trimmed) subscription name */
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
}

const STRATEGY_LABELS: Record<ResolveStrategy, string> = {
  newer: 'Keep newest (delete older)',
  pricier: 'Keep priciest (delete cheaper)',
}

/** Small pill button used for the two auto-resolve strategy choices. */
function StrategyButton({
  strategy,
  onClick,
  ariaLabel,
}: {
  strategy: ResolveStrategy
  onClick: () => void
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="flex items-center gap-1 text-xs text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-1 rounded-md transition text-left"
    >
      <Zap size={11} aria-hidden="true" />
      {STRATEGY_LABELS[strategy]}
    </button>
  )
}

export default function DuplicatesPanel({
  groups,
  onMarkUnique,
  onAutoResolveGroup,
  onAutoResolveAll,
  onDelete,
}: Props) {
  if (groups.length === 0) return null

  const twoItemGroups = groups.filter((g) => g.subscriptions.length === 2)
  const skippedGroups = groups.length - twoItemGroups.length

  return (
    <div className="space-y-3">
      {/* ── Global auto-resolve (only when 2-item groups exist) ─────────── */}
      {twoItemGroups.length > 0 && (
        <div className="px-1 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-amber-800 font-medium">
              Auto-resolve {twoItemGroups.length} two-entry group
              {twoItemGroups.length !== 1 ? 's' : ''}:
            </span>
            <StrategyButton strategy="newer" onClick={() => onAutoResolveAll('newer')} />
            <StrategyButton strategy="pricier" onClick={() => onAutoResolveAll('pricier')} />
          </div>
          {skippedGroups > 0 && (
            <p className="text-xs text-amber-800">
              {skippedGroups} group{skippedGroups !== 1 ? 's' : ''} with three or more entries{' '}
              {skippedGroups !== 1 ? 'are' : 'is'} not included. Resolve{' '}
              {skippedGroups !== 1 ? 'them' : 'it'} manually.
            </p>
          )}
        </div>
      )}

      {/* ── Per-group ────────────────────────────────────────────────────── */}
      {groups.map((group) => {
        const isTwo = group.subscriptions.length === 2
        const groupName = group.subscriptions[0].name
        return (
          <div
            key={group.key}
            className="bg-white rounded-2xl border border-amber-200 overflow-hidden"
          >
            {/* Group header */}
            <div className="flex items-center gap-2 flex-wrap px-4 py-2.5 bg-amber-50 border-b border-amber-100">
              <span className="text-sm font-semibold text-amber-900 truncate min-w-0">
                {groupName}
              </span>
              <span className="shrink-0 text-xs text-amber-800 bg-amber-200 px-1.5 py-0.5 rounded-full font-medium">
                ×{group.subscriptions.length}
              </span>

              {/* Per-group auto-resolve (2-item groups only) */}
              {isTwo && (
                <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                  {(['newer', 'pricier'] as const).map((strategy) => (
                    <StrategyButton
                      key={strategy}
                      strategy={strategy}
                      ariaLabel={`${STRATEGY_LABELS[strategy]}: ${groupName}`}
                      onClick={() => onAutoResolveGroup(group, strategy)}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Rows */}
            <div className="divide-y divide-gray-100">
              {group.subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-gray-50 transition"
                >
                  <ProviderLogo name={sub.provider_name} imageUrl={sub.image_url} size={36} />

                  <div className="flex-1 min-w-[11rem]">
                    <div className="flex items-center gap-2 flex-wrap">
                      {sub.provider_name && (
                        <span className="text-xs text-gray-600">{sub.provider_name}</span>
                      )}
                      {sub.category_name && (
                        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                          {sub.category_name}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Added {new Date(sub.created_at).toLocaleDateString()} ·{' '}
                      {sub.recurring_date ?? 'no payment date'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 ml-auto sm:ml-0">
                    <IntervalBadge interval={sub.recurring_interval} />

                    <CurrencyDisplay
                      amount={sub.amount}
                      currency={sub.currency}
                      className="font-semibold text-gray-700 text-sm shrink-0"
                    />

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMarkUnique(sub)}
                        aria-label={`Keep ${sub.name} as intentional`}
                        title="Mark as intentional — exclude from duplicate detection"
                        className="flex items-center gap-1 text-xs text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-2 rounded-lg transition"
                      >
                        <CheckCircle size={13} aria-hidden="true" />
                        Keep
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(sub)}
                        aria-label={`Delete ${sub.name}`}
                        title="Delete this subscription"
                        className="p-2.5 text-gray-500 hover:text-red-600 rounded-lg transition"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
