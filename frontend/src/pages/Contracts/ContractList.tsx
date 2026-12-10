/** One grouped surface of contract rows; from 1024px the rows line up under sortable column headers. */

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import clsx from 'clsx'
import ContractRow from '../../components/ContractRow'
import { ROW_GRID, SELECT_GRID } from './grid'
import type { Contract, Group, Sort, SortKey } from './model'

interface Props {
  groups: Group[]
  today: string
  sort: Sort | null
  onSort: (key: SortKey) => void
  bucketColor: (id: string) => string
  /** Set when several buckets are listed together. */
  bucketName?: (id: string) => string | undefined
  duplicateIds: Set<string>
  selected: Set<string> | null
  onToggle: (key: string) => void
  onOpen: (c: Contract) => void
  onDelete: (c: Contract) => void
  onSetDuplicateMark: (c: Contract, ignored: boolean) => void
}

const COLUMNS: { key: SortKey; label: string; area: string }[] = [
  { key: 'due', label: 'Due', area: '[grid-area:due] justify-self-center' },
  { key: 'name', label: 'Name', area: '[grid-area:name]' },
  { key: 'owner', label: 'Owner', area: '[grid-area:meta]' },
  { key: 'interval', label: 'How often', area: '[grid-area:interval]' },
  { key: 'amount', label: 'Amount', area: '[grid-area:amount] justify-self-end' },
]

export default function ContractList({
  groups,
  today,
  sort,
  onSort,
  bucketColor,
  bucketName,
  duplicateIds,
  selected,
  onToggle,
  onOpen,
  onDelete,
  onSetDuplicateMark,
}: Props) {
  return (
    <div role="table" aria-label="Contracts" className="rounded-card bg-surface py-1 shadow-card">
      <div role="rowgroup" className="hidden border-b border-hairline lg:block">
        <div role="row" className={clsx(selected ? SELECT_GRID : ROW_GRID, 'py-1')}>
          {selected ? <div role="columnheader" aria-label="Selected" className="[grid-area:check]" /> : null}
          {COLUMNS.map((col) => {
            const dir = sort?.key === col.key ? sort.dir : null
            return (
              <div
                key={col.key}
                role="columnheader"
                aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                className={col.area}
              >
                <button
                  type="button"
                  onClick={() => onSort(col.key)}
                  className="inline-flex min-h-10 items-center gap-1 rounded-full text-caption font-bold text-ink-soft hover:text-ink"
                >
                  {col.label}
                  {dir === 'asc' ? (
                    <ArrowUp size={14} aria-hidden="true" />
                  ) : dir === 'desc' ? (
                    <ArrowDown size={14} aria-hidden="true" />
                  ) : (
                    <ArrowUpDown size={14} aria-hidden="true" />
                  )}
                </button>
              </div>
            )
          })}
          {selected ? null : <div role="columnheader" aria-label="Actions" className="[grid-area:menu]" />}
        </div>
      </div>

      {groups.map((group) => (
        <div role="rowgroup" key={group.id} className="divide-y divide-hairline border-hairline [&:not(:last-child)]:border-b">
          <div role="row">
            <div role="cell" aria-colspan={6} className="px-4 pb-2 pt-4 lg:px-5">
              <h2 className="text-lead font-extrabold text-ink">{group.title}</h2>
            </div>
          </div>
          {group.rows.map(({ contract, due }) => (
            <ContractRow
              key={contract.key}
              contract={contract}
              due={due}
              today={today}
              dueStyle={group.id === 'later' ? 'month' : 'weekday'}
              bucketColor={bucketColor(contract.bucketId)}
              bucketName={bucketName?.(contract.bucketId)}
              possibleDuplicate={contract.kind === 'subscription' && duplicateIds.has(contract.id)}
              selection={
                selected
                  ? { checked: selected.has(contract.key), onToggle: () => onToggle(contract.key) }
                  : undefined
              }
              onOpen={() => onOpen(contract)}
              onDelete={() => onDelete(contract)}
              onSetDuplicateMark={(ignored) => onSetDuplicateMark(contract, ignored)}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
