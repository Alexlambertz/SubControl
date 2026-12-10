/**
 * One contract as a table row. The name is a button stretched over the whole row
 * (it opens the contract); the overflow menu sits above it. In select mode the
 * name labels a checkbox instead.
 */

import { useId } from 'react'
import { CopyCheck, CopyX, MoreHorizontal, Paperclip, Pencil, Shield, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { INTERVAL_LABELS } from '../types'
import { ROW_GRID, SELECT_GRID } from '../pages/Contracts/grid'
import { isEnded, shortDate, type Contract } from '../pages/Contracts/model'
import { BucketChip, OwnerChip } from './Chip'
import Icon from './Icon'
import IconButton from './IconButton'
import Money from './Money'
import ProviderLogo from './ProviderLogo'
import { AnchoredMenu, MenuItem } from './ProfileMenu'

interface Props {
  contract: Contract
  /** Date for the day column; null shows how often it is billed. */
  due: string | null
  today: string
  /** Second line of the day column: weekday for this month, month name for later dates. */
  dueStyle: 'weekday' | 'month'
  bucketColor: string
  /** Set when several buckets are listed together. */
  bucketName?: string
  possibleDuplicate: boolean
  selection?: { checked: boolean; onToggle: () => void }
  onOpen: () => void
  onDelete: () => void
  onSetDuplicateMark: (ignored: boolean) => void
}

function DayColumn({ due, dueStyle, interval }: Pick<Props, 'due' | 'dueStyle'> & { interval: Contract['interval'] }) {
  if (!due) {
    return (
      <span className="block text-center text-caption font-bold leading-tight text-ink-muted">
        {INTERVAL_LABELS[interval]}
      </span>
    )
  }
  const [y, m, d] = due.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return (
    <time dateTime={due} className="num block text-center leading-tight">
      <span className="block text-title font-extrabold text-ink">{String(d).padStart(2, '0')}</span>{' '}
      <span className="block text-caption font-bold uppercase text-ink-muted">
        {date.toLocaleDateString('en-US', dueStyle === 'weekday' ? { weekday: 'short' } : { month: 'short' })}
      </span>
    </time>
  )
}

export default function ContractRow({
  contract: c,
  due,
  today,
  dueStyle,
  bucketColor,
  bucketName,
  possibleDuplicate,
  selection,
  onOpen,
  onDelete,
  onSetDuplicateMark,
}: Props) {
  const checkboxId = useId()
  const ended = isEnded(c, today)

  const details = (
    <>
      {c.kind === 'insurance' ? (
        <span className="inline-flex items-center gap-1">
          <Shield size={14} strokeWidth={1.75} aria-hidden="true" />
          Insurance
        </span>
      ) : null}
      {c.category ? <span className="truncate">{c.category}</span> : null}
      {c.endDate ? (
        <span className={clsx(!ended && 'font-bold text-warning')}>
          {ended ? 'Ended' : 'Ends'} {shortDate(c.endDate, today)}
        </span>
      ) : null}
      {possibleDuplicate ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap font-bold text-warning">
          <CopyX size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
          Possible duplicate
        </span>
      ) : null}
      {c.documents > 0 ? (
        <span className="inline-flex items-center gap-1">
          <Paperclip size={14} strokeWidth={1.75} aria-hidden="true" />
          {c.documents}
          <span className="sr-only">{c.documents === 1 ? ' document' : ' documents'}</span>
        </span>
      ) : null}
    </>
  )

  const stretched = 'block max-w-full text-left text-body font-bold text-ink after:absolute after:inset-0'
  const name = <span className="line-clamp-2 break-words lg:line-clamp-1">{c.name}</span>

  return (
    <div
      role="row"
      className={clsx(
        'relative min-h-[4.5rem] py-3 transition-colors duration-(--duration-press)',
        selection?.checked ? 'bg-action-soft' : 'hover:bg-ground-deep',
        'has-[[data-row-target]:focus-visible]:bg-ground-deep',
        selection ? SELECT_GRID : ROW_GRID,
      )}
    >
      {selection ? (
        <div role="cell" className="flex [grid-area:check]">
          <input
            id={checkboxId}
            type="checkbox"
            checked={selection.checked}
            onChange={selection.onToggle}
            aria-label={`Select ${c.name}`}
            className="relative z-10 size-5"
          />
        </div>
      ) : null}

      <div role="cell" className="[grid-area:due]">
        <DayColumn due={due} dueStyle={dueStyle} interval={c.interval} />
      </div>

      <div role="cell" className="flex min-w-0 gap-2 self-baseline [grid-area:name] lg:gap-3 lg:self-center">
        {/* Hidden on the narrowest phones, where the name needs the width. */}
        <ProviderLogo
          name={c.company || c.name}
          imageUrl={c.imageUrl}
          className="self-start max-[359px]:hidden lg:self-center"
        />
        <div className="min-w-0 flex-1 self-baseline lg:self-center">
          {selection ? (
            <label htmlFor={checkboxId} className={clsx(stretched, 'cursor-pointer')}>
              {name}
            </label>
          ) : (
            <button type="button" data-row-target onClick={onOpen} className={clsx(stretched, 'cursor-pointer')}>
              {name}
            </button>
          )}
          <div className="hidden flex-wrap items-center gap-x-3 text-caption text-ink-muted lg:flex">
            {details}
          </div>
        </div>
      </div>

      <div
        role="cell"
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 self-start pt-0.5 text-caption text-ink-muted [grid-area:meta] min-[360px]:pl-8 lg:self-center lg:pl-0 lg:pt-0"
      >
        {c.owner ? <OwnerChip name={c.owner} color={bucketColor} /> : null}
        {bucketName ? <BucketChip name={bucketName} color={bucketColor} /> : null}
        <span className="contents lg:hidden">
          {c.interval !== 'monthly' && due ? <span>{INTERVAL_LABELS[c.interval]}</span> : null}
          {details}
        </span>
      </div>

      <div role="cell" className="hidden text-body text-ink-soft [grid-area:interval] lg:block">
        {INTERVAL_LABELS[c.interval]}
      </div>

      <div role="cell" className="self-baseline text-right [grid-area:amount] max-[359px]:text-left lg:self-center">
        <Money amount={c.amount} currency={c.currency} size="lead" />
      </div>

      {selection ? null : (
        <div role="cell" className="-mr-2 flex justify-end [grid-area:menu] md:relative md:has-[[aria-expanded=true]]:z-20">
          <AnchoredMenu
            label={`Actions for ${c.name}`}
            popoverClass="w-60"
            trigger={(props) => (
              <IconButton {...props} aria-label={`Actions for ${c.name}`}>
                <Icon icon={MoreHorizontal} />
              </IconButton>
            )}
          >
            <MenuItem onSelect={onOpen} lead={<Icon icon={Pencil} />}>
              Edit
            </MenuItem>
            {possibleDuplicate ? (
              <MenuItem onSelect={() => onSetDuplicateMark(true)} lead={<Icon icon={CopyCheck} />}>
                Not a duplicate
              </MenuItem>
            ) : null}
            {c.ignoreDuplicate ? (
              <MenuItem onSelect={() => onSetDuplicateMark(false)} lead={<Icon icon={CopyX} />}>
                Check for duplicates
              </MenuItem>
            ) : null}
            <MenuItem onSelect={onDelete} lead={<Icon icon={Trash2} className="text-danger" />}>
              Delete
            </MenuItem>
          </AnchoredMenu>
        </div>
      )}
    </div>
  )
}
