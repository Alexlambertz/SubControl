/**
 * The glance, told as a sentence: what this month costs, how that compares to usual,
 * and the track that shows it.
 */

import type { ReactNode } from 'react'
import Card from './Card'
import Money from './Money'
import Track from './Track'
import { currentMonth, formatMonth } from './MonthPicker'

// eslint-disable-next-line react-refresh/only-export-components
export function formatMoneyText(amount: number): string {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(amount)
}

/** The words for a month: headline parts and the comparison with a usual month. */
// eslint-disable-next-line react-refresh/only-export-components
export function monthPhrase(month: string, total: number, usual: number, today = new Date()) {
  const now = currentMonth(today)
  const past = month < now
  const monthName = formatMonth(month, 'name')
  const when = month.slice(0, 4) === now.slice(0, 4) ? monthName : formatMonth(month, 'long')
  const nothingDue = Math.round(total * 100) === 0
  const difference = Math.round((total - usual) * 100)
  const was = past ? 'That was' : 'That’s'

  let comparison: string | null = null
  if (nothingDue) {
    if (usual > 0) comparison = `You usually pay ${formatMoneyText(usual)} a month.`
  } else if (usual > 0) {
    if (difference === 0) {
      comparison = past ? 'That was a usual month.' : 'That’s what you usually pay.'
    } else {
      const direction = difference > 0 ? 'more' : 'less'
      comparison = `${was} ${formatMoneyText(Math.abs(difference) / 100)} ${direction} than usual.`
    }
  }

  return {
    monthName,
    isCurrent: month === now,
    lead: nothingDue ? null : past ? 'You paid' : 'You’ll pay',
    when: `in ${when}`,
    nothing: `Nothing ${past ? 'was' : 'is'} due in ${when}.`,
    comparison,
  }
}

interface Props {
  /** "YYYY-MM" of the figures shown. */
  month: string
  total: number
  usual: number
  today?: Date
}

function Amount({ label, amount }: { label: string; amount: number }) {
  return (
    <span className="text-caption text-ink-muted sm:text-body">
      {label} <Money amount={amount} className="font-extrabold text-ink" />
    </span>
  )
}

export default function MonthSummary({ month, total, usual, today }: Props) {
  const phrase = monthPhrase(month, total, usual, today)
  const above = Math.round((total - usual) * 100) / 100

  let legend: ReactNode = null
  if (usual > 0 && above > 0) {
    legend = (
      <>
        <Amount label="Usual" amount={usual} />
        {/* The difference to a usual month, not the sum of any particular charges. */}
        <Amount
          label={phrase.isCurrent ? 'Extra this month' : `Extra in ${phrase.monthName}`}
          amount={above}
        />
      </>
    )
  } else if (usual > 0 && above < 0) {
    legend = (
      <>
        <Amount label={phrase.isCurrent ? 'This month' : phrase.monthName} amount={total} />
        <Amount label="Usual" amount={usual} />
      </>
    )
  } else if (usual > 0) {
    legend = <Amount label="Usual" amount={usual} />
  }

  return (
    <Card as="section" aria-labelledby="month-summary-title" className="p-5 sm:p-6 lg:p-7">
      <h2 id="month-summary-title" className="text-[length:min(var(--text-headline),6.2vw)] font-extrabold leading-tight text-ink lg:text-[length:1.75rem]">
        {phrase.lead === null ? (
          phrase.nothing
        ) : (
          <>
            <span className="block sm:inline">{phrase.lead} </span>
            <Money
              amount={total}
              className="text-[length:min(var(--text-total),10.5vw)] font-extrabold leading-[1.1] tracking-[-0.02em] lg:text-[length:3.25rem]"
            />{' '}
            <span className="inline-block">{phrase.when}</span>
          </>
        )}
      </h2>
      {phrase.comparison ? (
        <p className="mt-2 text-lead font-medium text-ink-soft">{phrase.comparison}</p>
      ) : null}
      {total > 0 || usual > 0 ? (
        <div className="mt-3">
          <Track
            key={`${month}:${total}:${usual}`}
            total={total}
            usual={usual}
            label={
              `${phrase.monthName}: ${formatMoneyText(total)}.` +
              (usual > 0 ? ` Usual: ${formatMoneyText(usual)}.` : '')
            }
          />
        </div>
      ) : null}
      {legend ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {legend}
        </div>
      ) : null}
    </Card>
  )
}
