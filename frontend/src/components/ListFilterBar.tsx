/**
 * Search field plus a Filters button, with the active filters shown as removable chips.
 */

import { useId } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import clsx from 'clsx'
import Button from './Button'
import { fieldControlClass } from './Field'
import Icon from './Icon'

export interface FilterChip {
  key: string
  label: string
  onRemove: () => void
}

interface Props {
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
  onOpenFilters: () => void
  chips: FilterChip[]
  className?: string
}

export default function ListFilterBar({
  search,
  onSearchChange,
  searchPlaceholder,
  onOpenFilters,
  chips,
  className,
}: Props) {
  const id = useId()
  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={id} className="sr-only">
            Filter this list
          </label>
          <Icon
            icon={Search}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft"
          />
          <input
            id={id}
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className={clsx(fieldControlClass, 'min-h-12 rounded-full! pl-11 [&::-webkit-search-cancel-button]:grayscale')}
          />
        </div>
        <Button variant="secondary" onClick={onOpenFilters} aria-haspopup="dialog" className="shrink-0 max-sm:px-4">
          <Icon icon={SlidersHorizontal} />
          Filters
          {chips.length > 0 ? <span className="num">({chips.length})</span> : null}
        </Button>
      </div>
      {chips.length > 0 ? (
        <ul aria-label="Active filters" className="mt-2 flex flex-wrap gap-2">
          {chips.map((chip) => (
            <li key={chip.key} className="max-w-full">
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove filter ${chip.label}`}
                className="inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full bg-action-soft pl-4 pr-3 text-caption font-bold text-action-text pointer-coarse:min-h-11"
              >
                <span className="truncate">{chip.label}</span>
                <X size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
