import { ChevronDown, Layers, Settings2 } from 'lucide-react'
import clsx from 'clsx'
import { useBucketScope } from '../state/bucketScope'
import Icon from './Icon'
import { AnchoredMenu, MenuItem } from './ProfileMenu'

export default function BucketSwitcher() {
  const { bucketId, setBucketId, buckets, bucketColor } = useBucketScope()
  const current = buckets.find((b) => b.id === bucketId)
  const name = current?.name ?? 'All buckets'

  return (
    <AnchoredMenu
      label="Choose bucket"
      popoverClass="w-64"
      trigger={(props, open) => (
        <button
          type="button"
          {...props}
          aria-label={`Bucket: ${name}`}
          className={clsx(
            'inline-flex min-h-11 min-w-11 max-w-full items-center justify-center gap-1.5 rounded-full bg-surface pl-3 pr-2 text-body font-bold text-ink shadow-card lg:gap-2 lg:pl-4 lg:pr-3',
            'transition-[transform,background-color] duration-(--duration-press) ease-out-quart active:scale-[0.98] hover:bg-ground-deep',
            open && 'bg-ground-deep',
          )}
        >
          {current ? (
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: bucketColor(current.id) }}
            />
          ) : (
            <Icon icon={Layers} className="shrink-0 text-ink-soft" />
          )}
          {/* Too narrow for even a few letters: dot and chevron; the button keeps its name. */}
          <span className="min-w-0 truncate @max-[5.5rem]:hidden">{name}</span>
          <Icon icon={ChevronDown} className="shrink-0 text-ink-soft max-lg:size-4" />
        </button>
      )}
    >
      <MenuItem
        checked={bucketId === 'all'}
        onSelect={() => setBucketId('all')}
        lead={<Icon icon={Layers} className="text-ink-soft" />}
      >
        All buckets
      </MenuItem>
      {buckets.map((b) => (
        <MenuItem
          key={b.id}
          checked={bucketId === b.id}
          onSelect={() => setBucketId(b.id)}
          lead={
            <span
              aria-hidden="true"
              className="ml-1.5 mr-1 size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: bucketColor(b.id) }}
            />
          }
        >
          {b.name}
        </MenuItem>
      ))}
      <div role="separator" className="my-2 h-px bg-hairline" />
      <MenuItem to="/settings/buckets" lead={<Icon icon={Settings2} className="text-ink-soft" />}>
        Manage buckets
      </MenuItem>
    </AnchoredMenu>
  )
}
