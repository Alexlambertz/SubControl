/** Review and trim: possible duplicates, contracts ending soon, and the most expensive ones. */

import type { ReactNode } from 'react'
import Button from '../../components/Button'
import Card from '../../components/Card'
import DuplicatesPanel, { type DuplicateGroup } from '../../components/DuplicatesPanel'
import Money from '../../components/Money'
import type { Subscription } from '../../types'
import type { ResolveStrategy } from '../../utils/duplicates'
import {
  ENDING_WINDOW_DAYS,
  endingSoon,
  monthlyAmount,
  mostExpensive,
  plural,
  shortDate,
  type Contract,
} from './model'

interface Props {
  contracts: Contract[]
  duplicates: DuplicateGroup[]
  today: string
  bucketName?: (id: string) => string | undefined
  bucketColor: (id: string) => string
  onOpen: (c: Contract) => void
  onMarkUnique: (sub: Subscription) => void
  onAutoResolveGroup: (group: DuplicateGroup, strategy: ResolveStrategy) => void
  onAutoResolveAll: (strategy: ResolveStrategy) => void
  onDeleteDuplicate: (sub: Subscription) => void
  onResetMarks: () => void
}

function Section({ title, sentence, children }: { title: string; sentence: string; children?: ReactNode }) {
  return (
    <Card as="section">
      <h2 className="text-lead font-extrabold text-ink">{title}</h2>
      <p className="mt-1 max-w-[60ch] text-body text-ink-soft">{sentence}</p>
      {children}
    </Card>
  )
}

function Item({
  contract,
  detail,
  amount,
  dot,
  onOpen,
}: {
  contract: Contract
  detail: string
  amount: ReactNode
  dot: string
  onOpen: () => void
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-bold text-ink">{contract.name}</p>
        <p className="truncate text-caption text-ink-muted">{detail}</p>
      </div>
      <div className="text-right">{amount}</div>
      <Button variant="secondary" size="sm" onClick={onOpen} aria-label={`Open ${contract.name}`}>
        Open
      </Button>
    </li>
  )
}

export default function ReviewTab({
  contracts,
  duplicates,
  today,
  bucketName,
  bucketColor,
  onOpen,
  onMarkUnique,
  onAutoResolveGroup,
  onAutoResolveAll,
  onDeleteDuplicate,
  onResetMarks,
}: Props) {
  const ending = endingSoon(contracts, today)
  const expensive = mostExpensive(contracts, today)
  const marked = contracts.filter((c) => c.ignoreDuplicate).length

  const detail = (c: Contract, text: string) =>
    [text, c.kind === 'insurance' ? 'Insurance' : null, bucketName?.(c.bucketId)].filter(Boolean).join(' · ')

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-5">
      <Section
        title="Possible duplicates"
        sentence={
          duplicates.length
            ? 'These share a name, so you may be paying twice. Deleting one takes it out of your totals for good.'
            : 'No two subscriptions share a name.'
        }
      >
        <DuplicatesPanel
          groups={duplicates}
          bucketName={bucketName}
          onMarkUnique={onMarkUnique}
          onAutoResolveGroup={onAutoResolveGroup}
          onAutoResolveAll={onAutoResolveAll}
          onDelete={onDeleteDuplicate}
        />
        {marked > 0 ? (
          <Button variant="ghost" size="sm" onClick={onResetMarks} className="mt-2 -ml-3">
            Check {plural(marked, 'marked subscription')} again
          </Button>
        ) : null}
      </Section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:gap-5">
        <Section
          title="Ending soon"
          sentence={
            ending.length
              ? 'These stop on the date shown and then drop out of your costs. Open one to extend it.'
              : `Nothing ends in the next ${ENDING_WINDOW_DAYS} days.`
          }
        >
          {ending.length > 0 ? (
            <ul className="mt-2 divide-y divide-hairline">
              {ending.map((c) => (
                <Item
                  key={c.key}
                  contract={c}
                  dot={bucketColor(c.bucketId)}
                  detail={detail(c, `Ends ${shortDate(c.endDate!, today)}`)}
                  amount={<Money amount={c.amount} currency={c.currency} size="body" />}
                  onOpen={() => onOpen(c)}
                />
              ))}
            </ul>
          ) : null}
        </Section>

        <Section
          title="Most expensive"
          sentence={
            expensive.length
              ? 'Cancelling one of these saves the most each month.'
              : 'There are no running contracts to compare.'
          }
        >
          {expensive.length > 0 ? (
            <ul className="mt-2 divide-y divide-hairline">
              {expensive.map((c) => (
                <Item
                  key={c.key}
                  contract={c}
                  dot={bucketColor(c.bucketId)}
                  detail={detail(c, c.company ?? '')}
                  amount={
                    <>
                      <Money amount={monthlyAmount(c)} currency={c.currency} size="body" />
                      <span className="block text-caption text-ink-muted">a month</span>
                    </>
                  }
                  onOpen={() => onOpen(c)}
                />
              ))}
            </ul>
          ) : null}
        </Section>
      </div>
    </div>
  )
}
