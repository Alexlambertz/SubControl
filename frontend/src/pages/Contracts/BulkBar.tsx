import { useEffect, useRef } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import Button from '../../components/Button'
import Icon from '../../components/Icon'

interface Props {
  visibleSelected: number
  hiddenSelected: number
  visibleCount: number
  onToggleAll: () => void
  onDeselectHidden: () => void
  onEdit: () => void
  onDelete: () => void
  onDone: () => void
}

/** Sticky above the bottom bar. Edit and Delete only ever reach the visible selected rows. */
export default function BulkBar({
  visibleSelected,
  hiddenSelected,
  visibleCount,
  onToggleAll,
  onDeselectHidden,
  onEdit,
  onDelete,
  onDone,
}: Props) {
  const allRef = useRef<HTMLInputElement>(null)
  const all = visibleCount > 0 && visibleSelected === visibleCount

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = visibleSelected > 0 && !all
  }, [visibleSelected, all])

  return (
    <div
      role="region"
      aria-label="Selected contracts"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 mx-auto max-w-[640px] rounded-card border border-hairline bg-surface px-4 py-3 shadow-float lg:sticky lg:inset-x-auto lg:bottom-4 lg:mt-4 lg:max-w-none"
    >
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-4">
          <label className="flex min-h-11 items-center gap-3 text-body font-bold text-ink">
            <input
              ref={allRef}
              type="checkbox"
              checked={all}
              disabled={visibleCount === 0}
              onChange={onToggleAll}
              className="size-5"
            />
            Select all visible
          </label>
          <span role="status" className="num text-body text-ink-soft">
            {visibleSelected} selected
            {hiddenSelected > 0 ? ` (${hiddenSelected} hidden by filters)` : ''}
          </span>
          {hiddenSelected > 0 ? (
            <Button variant="ghost" size="sm" onClick={onDeselectHidden}>
              Deselect hidden
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={onEdit} disabled={visibleSelected === 0}>
            <Icon icon={Pencil} />
            Edit
          </Button>
          <Button variant="secondary" size="sm" onClick={onDelete} disabled={visibleSelected === 0}>
            <Icon icon={Trash2} className="text-danger" />
            Delete
          </Button>
          <Button variant="ghost" size="sm" onClick={onDone} className="ml-auto">
            Done
          </Button>
        </div>
      </div>
    </div>
  )
}
