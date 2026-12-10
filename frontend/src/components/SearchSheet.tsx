/**
 * Global search sheet, opened from the header search control or Cmd/Ctrl+K.
 *
 * A combobox (input) drives a listbox of grouped results: Contracts, Buckets,
 * Actions. Arrow keys move the active option, Enter opens it, Escape closes
 * the sheet (handled by Sheet). The panel only mounts while open, so every
 * opening starts with an empty query.
 */

import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { FolderOpen, MessageCircle, Plus, Upload } from 'lucide-react'
import clsx from 'clsx'
import { searchApi } from '../api/search'
import { useBucketScope } from '../state/bucketScope'
import type { SearchResultBucket, SearchResultSubscription } from '../types'
import { INTERVAL_LABELS } from '../types'
import AddContractSheet from './AddContractSheet'
import Field from './Field'
import Icon from './Icon'
import Money from './Money'
import Notice from './Notice'
import ProviderLogo from './ProviderLogo'
import QueryError from './QueryError'
import Sheet from './Sheet'
import Skeleton from './Skeleton'

const DEBOUNCE_MS = 250

interface Option {
  id: string
  label: string
  /** Glyph in a round tile; contracts bring their company logo instead. */
  icon?: ReactNode
  logo?: ReactNode
  /** Second line: bucket and interval for contracts, nothing otherwise. */
  detail?: string
  /** Bucket identity colour (identity only, never state). */
  color?: string
  /** Trailing amount for contracts. */
  amount?: { value: number; currency: string }
  onSelect: () => void
}

interface Group {
  heading: string
  items: Option[]
}

interface Props {
  open: boolean
  onClose: () => void
}

interface PanelProps {
  onClose: () => void
  onNavigate: (to: string) => void
  onAddContract: () => void
}

export default function SearchSheet({ open, onClose }: Props) {
  const navigate = useNavigate()
  const scope = useBucketScope()
  const [addOpen, setAddOpen] = useState(false)

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  const addContract = () => {
    onClose()
    setAddOpen(true)
  }

  return (
    <>
      {open ? <SearchPanel onClose={onClose} onNavigate={go} onAddContract={addContract} /> : null}
      {addOpen ? (
        <AddContractSheet
          bucketId={scope.bucketId === 'all' ? undefined : scope.bucketId}
          onClose={() => setAddOpen(false)}
        />
      ) : null}
    </>
  )
}

const ACTION_KEYWORDS: Record<'add' | 'import' | 'chat', string[]> = {
  add: ['add', 'new', 'create', 'contract', 'subscription', 'insurance'],
  import: ['import', 'csv', 'document', 'upload', 'file'],
  chat: ['chat', 'ask', 'assistant', 'ai'],
}

function SearchPanel({ onClose, onNavigate, onAddContract }: PanelProps) {
  const scope = useBucketScope()
  const baseId = useId()
  const listId = `${baseId}-list`
  const [input, setInput] = useState('')
  const [debounced, setDebounced] = useState('')
  const [active, setActive] = useState(0)
  const trimmed = input.trim()

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(input.trim()), DEBOUNCE_MS)
    return () => window.clearTimeout(t)
  }, [input])

  const {
    data,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['search', debounced],
    queryFn: () => searchApi.search(debounced),
    enabled: debounced.length > 0,
    staleTime: 30_000,
  })

  // Pending while the debounce runs or the first response for this query is in flight.
  const loading = trimmed !== '' && (trimmed !== debounced || isPending)
  const showResults = trimmed !== '' && debounced !== '' && !isError && !loading

  const contracts = showResults
    ? (data?.results.filter((r): r is SearchResultSubscription => r.type === 'subscription') ?? [])
    : []
  const buckets = showResults
    ? (data?.results.filter((r): r is SearchResultBucket => r.type === 'bucket') ?? [])
    : []

  const query = trimmed.toLowerCase()
  const matchesAction = (key: keyof typeof ACTION_KEYWORDS, label: string) =>
    query === '' ||
    label.toLowerCase().includes(query) ||
    ACTION_KEYWORDS[key].some((k) => k.startsWith(query) || query.startsWith(k))

  const actionItems: Option[] = [
    matchesAction('add', 'Add contract') && {
      id: 'action-add',
      label: 'Add contract',
      icon: <Icon icon={Plus} />,
      onSelect: onAddContract,
    },
    matchesAction('import', 'Import') && {
      id: 'action-import',
      label: 'Import',
      icon: <Icon icon={Upload} />,
      onSelect: () => onNavigate('/import'),
    },
    matchesAction('chat', 'Chat') && {
      id: 'action-chat',
      label: 'Chat',
      icon: <Icon icon={MessageCircle} />,
      onSelect: () => onNavigate('/chat'),
    },
  ].filter(Boolean) as Option[]

  const groups: Group[] = [
    {
      heading: 'Contracts',
      items: contracts.map((s) => ({
        id: `contract-${s.id}`,
        label: s.name,
        logo: (
          <ProviderLogo
            name={s.provider_name || s.name}
            imageUrl={s.image_url}
            className="size-9 rounded-[10px] text-body"
          />
        ),
        detail: [s.bucket_name, INTERVAL_LABELS[s.recurring_interval]].join(' · '),
        color: scope.bucketColor(s.bucket_id),
        amount: { value: s.amount, currency: s.currency },
        onSelect: () =>
          onNavigate(`/contracts?bucket=${encodeURIComponent(s.bucket_id)}&q=${encodeURIComponent(s.name)}`),
      })),
    },
    {
      heading: 'Buckets',
      items: buckets.map((b) => ({
        id: `bucket-${b.id}`,
        label: b.name,
        icon: <Icon icon={FolderOpen} />,
        color: scope.bucketColor(b.id),
        onSelect: () => onNavigate(`/contracts?bucket=${encodeURIComponent(b.id)}`),
      })),
    },
    { heading: 'Actions', items: actionItems },
  ].filter((g) => g.items.length > 0)

  const flat = groups.flatMap((g) => g.items)
  const activeIndex = flat.length === 0 ? -1 : Math.min(active, flat.length - 1)
  const activeOption = activeIndex >= 0 ? flat[activeIndex] : undefined
  const noResults = showResults && contracts.length === 0 && buckets.length === 0

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (flat.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((activeIndex + 1) % flat.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((activeIndex - 1 + flat.length) % flat.length)
    } else if (e.key === 'Enter' && activeOption) {
      e.preventDefault()
      activeOption.onSelect()
    }
  }

  const optionId = (o: Option) => `${baseId}-${o.id}`

  let optionIndex = 0
  const summary = loading
    ? 'Searching…'
    : showResults
      ? `${contracts.length + buckets.length} results`
      : ''

  return (
    <Sheet title="Search" onClose={onClose} hideTitle>
      <Field
        label="Search contracts and buckets"
        hideLabel
        as="input"
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        placeholder="Search contracts and buckets"
        data-autofocus
        value={input}
        onChange={(e) => {
          setInput(e.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
        aria-expanded={flat.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? optionId(activeOption) : undefined}
      />

      <p role="status" className="sr-only">
        {summary}
      </p>

      <div className="mt-4 flex flex-col gap-4">
        {isError && trimmed !== '' ? (
          <QueryError what="search results" onRetry={() => void refetch()} />
        ) : null}

        {loading ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : null}

        {noResults ? (
          <Notice variant="info">No contracts or buckets match “{trimmed}”.</Notice>
        ) : null}

        <div id={listId} role="listbox" aria-label="Search results" className="flex flex-col gap-4">
          {groups.map((group) => {
            const headingId = `${baseId}-${group.heading.toLowerCase()}`
            return (
              <div key={group.heading} role="group" aria-labelledby={headingId} className="flex flex-col gap-1">
                <div id={headingId} role="presentation" className="px-1 pb-1 text-caption font-bold text-ink-soft">
                  {group.heading}
                </div>
                {group.items.map((o) => {
                  const index = optionIndex++
                  const selected = index === activeIndex
                  return (
                    <div
                      key={o.id}
                      id={optionId(o)}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => setActive(index)}
                      onClick={o.onSelect}
                      className={clsx(
                        'flex min-h-14 cursor-pointer items-center gap-3 rounded-field px-3 py-2 text-ink',
                        selected && 'bg-ground-deep',
                      )}
                    >
                      {o.logo ?? (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ground text-ink-soft">
                          {o.icon}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          {o.color ? (
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: o.color }}
                            />
                          ) : null}
                          <span className="truncate text-body font-bold">{o.label}</span>
                        </span>
                        {o.detail ? (
                          <span className="block truncate text-caption text-ink-soft">{o.detail}</span>
                        ) : null}
                      </span>
                      {o.amount ? (
                        <Money amount={o.amount.value} currency={o.amount.currency} size="body" className="shrink-0" />
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </Sheet>
  )
}
