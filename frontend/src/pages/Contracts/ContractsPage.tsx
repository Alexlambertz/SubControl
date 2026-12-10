/** Contracts: every subscription and insurance of the scoped bucket(s) in one list, plus a review view. */

import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Upload, X } from 'lucide-react'
import clsx from 'clsx'
import { subscriptionsApi } from '../../api/subscriptions'
import AddContractSheet from '../../components/AddContractSheet'
import BulkEditModal from '../../components/BulkEditModal'
import Button from '../../components/Button'
import ContractSheet from '../../components/ContractSheet'
import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import IconButton from '../../components/IconButton'
import ListFilterBar, { type FilterChip } from '../../components/ListFilterBar'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import SegmentedControl from '../../components/SegmentedControl'
import Skeleton from '../../components/Skeleton'
import { usePageChrome } from '../../state/pageChrome'
import { INTERVAL_LABELS, type RecurringInterval, type Subscription } from '../../types'
import { pickLoser, type ResolveStrategy } from '../../utils/duplicates'
import type { DuplicateGroup } from '../../components/DuplicatesPanel'
import BulkBar from './BulkBar'
import { applyBulkUpdate, bulkFieldsFor, type BulkUpdate } from './bulkFields'
import ContractList from './ContractList'
import ContractsActions from './ContractsActions'
import DeleteDialog, { type DeleteRequest } from './DeleteDialog'
import { todayIso } from './dueDate'
import FiltersSheet from './FiltersSheet'
import {
  ENDING_WINDOW_DAYS,
  endingSoon,
  errorMessage,
  filterContracts,
  findDuplicates,
  formatMoney,
  fromSubscription,
  groupContracts,
  isMonth,
  monthLabel,
  plural,
  type Contract,
  type Filters,
  type KindFilter,
  type Sort,
  type SortKey,
} from './model'
import ReviewTab from './ReviewTab'
import { useContracts, useRefreshContracts } from './useContracts'

type View = 'list' | 'review'

interface Message {
  ok: boolean
  text: string
  undo?: () => void
}

const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'subscription', label: 'Subscriptions' },
  { value: 'insurance', label: 'Insurance' },
]

/** URL parameter per filter. */
const PARAM: Record<keyof Filters, string> = {
  kind: 'kind',
  q: 'q',
  month: 'month',
  category: 'category',
  owner: 'owner',
  interval: 'interval',
  endingSoon: 'ending',
}

function deleteRequest(c: Contract): DeleteRequest {
  const details = [c.company, `${formatMoney(c.amount, c.currency)} ${INTERVAL_LABELS[c.interval].toLowerCase()}`]
    .filter(Boolean)
    .join(', ')
  return {
    title: `Delete ${c.kind === 'insurance' ? 'insurance' : 'subscription'}`,
    message: `Delete "${c.name}" (${details})? It leaves your totals, and its documents and history are removed. This cannot be undone.`,
    confirmLabel: `Delete ${c.name}`,
    contracts: [c],
  }
}

function ListSkeleton() {
  return (
    <div role="status" aria-busy="true" className="divide-y divide-hairline rounded-card bg-surface py-1 shadow-card">
      <span className="sr-only">Loading contracts…</span>
      {[0, 1, 2, 3, 4].map((n) => (
        <div key={n} aria-hidden="true" className="flex min-h-[4.5rem] items-center gap-4 px-5 py-3">
          <Skeleton className="size-11" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  )
}

export default function ContractsPage() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const data = useContracts()
  const refresh = useRefreshContracts()
  const tabsId = useId()
  const today = todayIso()
  const { contracts, buckets, bucketId, bucketColor } = data

  // ── URL state ──────────────────────────────────────────────────────────────
  const view: View = params.get('view') === 'review' ? 'review' : 'list'
  const kindParam = params.get('kind')
  const urlQ = params.get('q') ?? ''
  const monthParam = params.get('month') ?? ''

  // The input keeps its own value so typing never waits for the router; the URL
  // is only read back after a navigation that did not come from this page.
  const [search, setSearch] = useState({ value: urlQ, key: location.key })
  const ownNavigation = (location.state as { fromFilters?: boolean } | null)?.fromFilters
  if (!ownNavigation && search.key !== location.key) setSearch({ value: urlQ, key: location.key })

  const filters: Filters = {
    kind: kindParam === 'subscription' || kindParam === 'insurance' ? kindParam : 'all',
    q: search.value,
    month: isMonth(monthParam) ? monthParam : '',
    category: params.get('category') ?? '',
    owner: params.get('owner') ?? '',
    interval: params.get('interval') ?? '',
    endingSoon: params.get('ending') === '1',
  }

  const patchParams = (patch: Record<string, string>) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('bucket')
        for (const [key, value] of Object.entries(patch)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace: true, state: { fromFilters: true } },
    )
  }

  const setFilters = (patch: Partial<Filters>) => {
    if (patch.q !== undefined) setSearch({ value: patch.q, key: location.key })
    patchParams(
      Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [
          PARAM[key as keyof Filters],
          value === true ? '1' : value === false || (key === 'kind' && value === 'all') ? '' : String(value),
        ]),
      ),
    )
  }

  const clearFilters = () =>
    setFilters({ kind: 'all', q: '', month: '', category: '', owner: '', interval: '', endingSoon: false })

  // ?bucket= has been applied to the scope by the route loader; drop it so it
  // cannot override a later choice in the bucket switcher.
  useEffect(() => {
    if (!params.has('bucket')) return
    const next = new URLSearchParams(params)
    next.delete('bucket')
    setParams(next, { replace: true, state: location.state })
  }, [params, setParams, location.state])

  // ── UI state ───────────────────────────────────────────────────────────────
  const [sort, setSort] = useState<Sort | null>(null)
  const [selected, setSelected] = useState<Set<string> | null>(null)
  const [open, setOpen] = useState<Contract | null>(null)
  const [adding, setAdding] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [bulkEdit, setBulkEdit] = useState(false)
  const [deletion, setDeletion] = useState<DeleteRequest | null>(null)
  const [message, setMessage] = useState<Message | null>(null)

  // Search results can ask for a contract to be opened through router state.
  const wanted = location.state as { openSubscriptionId?: string; openInsuranceId?: string } | null
  const wantedId = wanted?.openSubscriptionId ?? wanted?.openInsuranceId
  const [openedFor, setOpenedFor] = useState('')
  if (wantedId && openedFor !== location.key) {
    const match = contracts.find((c) => c.id === wantedId)
    if (match) {
      setOpenedFor(location.key)
      setOpen(match)
    }
  }

  const actions = (
    <ContractsActions
      selecting={selected !== null}
      onToggleSelect={() => {
        setSelected((prev) => (prev ? null : new Set()))
        if (view === 'review') patchParams({ view: '' })
      }}
      onError={(text) => setMessage({ ok: false, text })}
    />
  )
  // Between 1024 and 1280px the shell header has no room left, so the actions move beside the tabs.
  usePageChrome(
    { title: 'Contracts', actions: <div className="flex items-center gap-2 lg:max-xl:hidden">{actions}</div> },
    [selected !== null, view, params.toString()],
  )

  // ── Derived ────────────────────────────────────────────────────────────────
  const visible = filterContracts(contracts, filters, today)
  const groups = groupContracts(visible, today, filters.month, sort)
  const duplicates = findDuplicates(contracts)
  const duplicateIds = new Set(duplicates.flatMap((g) => g.subscriptions.map((s) => s.id)))
  const reviewCount = duplicates.length + endingSoon(contracts, today).length
  const visibleSelected = selected ? visible.filter((c) => selected.has(c.key)) : []
  const hiddenSelected = selected
    ? contracts.filter((c) => selected.has(c.key)).length - visibleSelected.length
    : 0
  const bucketName =
    bucketId === 'all' && buckets.length > 1
      ? (id: string) => buckets.find((b) => b.id === id)?.name
      : undefined
  const scopeName = buckets.find((b) => b.id === bucketId)?.name

  const chips: FilterChip[] = [
    filters.month && { key: 'month', label: `Due in ${monthLabel(filters.month)}`, onRemove: () => setFilters({ month: '' }) },
    filters.category && { key: 'category', label: `Category: ${filters.category}`, onRemove: () => setFilters({ category: '' }) },
    filters.owner && { key: 'owner', label: `Owner: ${filters.owner}`, onRemove: () => setFilters({ owner: '' }) },
    filters.interval && {
      key: 'interval',
      label: INTERVAL_LABELS[filters.interval as RecurringInterval] ?? filters.interval,
      onRemove: () => setFilters({ interval: '' }),
    },
    filters.endingSoon && {
      key: 'ending',
      label: `Ends within ${ENDING_WINDOW_DAYS} days`,
      onRemove: () => setFilters({ endingSoon: false }),
    },
  ].filter((c): c is FilterChip => !!c)
  const filtered = visible.length !== contracts.length

  // ── Actions ────────────────────────────────────────────────────────────────
  const toggleSort = (key: SortKey) =>
    setSort((prev) => {
      if (prev?.key !== key) return { key, dir: 'asc' }
      return prev.dir === 'asc' ? { key, dir: 'desc' } : null
    })

  const toggleSelected = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const toggleAllVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev)
      const all = visible.every((c) => next.has(c.key))
      for (const c of visible) {
        if (all) next.delete(c.key)
        else next.add(c.key)
      }
      return next
    })

  const setDuplicateMark = async (c: Contract, ignored: boolean) => {
    try {
      await subscriptionsApi.setIgnoreDuplicate(c.bucketId, c.id, ignored)
      void refresh()
      setMessage(
        ignored
          ? {
              ok: true,
              text: `Marked "${c.name}" as not a duplicate.`,
              undo: () => void setDuplicateMark(c, false),
            }
          : { ok: true, text: `"${c.name}" is checked for duplicates again.` },
      )
    } catch (e) {
      setMessage({ ok: false, text: `Could not change "${c.name}". ${errorMessage(e, 'Try again.')}` })
    }
  }

  const resetMarks = async () => {
    const marked = contracts.filter((c) => c.ignoreDuplicate)
    const results = await Promise.allSettled(
      marked.map((c) => subscriptionsApi.setIgnoreDuplicate(c.bucketId, c.id, false)),
    )
    void refresh()
    const failed = marked.filter((_, i) => results[i].status === 'rejected')
    setMessage(
      failed.length === 0
        ? { ok: true, text: `${plural(marked.length, 'subscription')} checked for duplicates again.` }
        : { ok: false, text: `Could not reset ${failed.map((c) => c.name).join(', ')}. Try again.` },
    )
  }

  const deleteSubscription = (sub: Subscription) => setDeletion(deleteRequest(fromSubscription(sub)))

  const resolveGroup = (group: DuplicateGroup, strategy: ResolveStrategy) =>
    deleteSubscription(pickLoser(group.subscriptions as [Subscription, Subscription], strategy))

  const resolveAll = (strategy: ResolveStrategy) => {
    const pairs = duplicates.filter((g) => g.subscriptions.length === 2)
    const losers = pairs.map((g) =>
      fromSubscription(pickLoser(g.subscriptions as [Subscription, Subscription], strategy)),
    )
    if (losers.length === 0) return
    const skipped = duplicates.length - pairs.length
    const keep = strategy === 'newer' ? 'most recently added' : 'most expensive'
    setDeletion({
      title: 'Resolve duplicates',
      message:
        `Delete ${plural(losers.length, 'subscription')}, keeping the ${keep} one in each pair? This cannot be undone.` +
        (skipped > 0 ? ` ${plural(skipped, 'group')} with three or more entries will not be changed.` : ''),
      confirmLabel: `Delete ${losers.length}`,
      contracts: losers,
    })
  }

  const deleteSelected = () => {
    const n = visibleSelected.length
    if (n === 0) return
    setDeletion({
      title: 'Delete selected contracts',
      message: `Delete ${plural(n, 'contract')}? Their documents and history are removed too. This cannot be undone.`,
      confirmLabel: `Delete ${n}`,
      contracts: visibleSelected,
    })
  }

  const applyBulk = async (update: BulkUpdate) => {
    const targets = visibleSelected
    const done = new Set<string>()
    const reasons: string[] = []
    for (const c of targets) {
      try {
        await applyBulkUpdate(c, update)
        done.add(c.key)
      } catch (e) {
        reasons.push(`${c.name}: ${errorMessage(e, 'could not be updated')}`)
      }
    }
    if (done.size > 0) await refresh()
    if (reasons.length > 0) {
      // Keep only what still needs the change selected, so Retry targets exactly those.
      setSelected((prev) => new Set([...(prev ?? [])].filter((key) => !done.has(key))))
      throw new Error(`${done.size} of ${targets.length} updated. Failed: ${reasons.join('; ')}`)
    }
    setBulkEdit(false)
    setSelected(null)
    setMessage({ ok: true, text: `Updated ${plural(done.size, 'contract')}.` })
  }

  const closeSheet = () => {
    setOpen(null)
    void refresh()
  }

  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const next: View = view === 'list' ? 'review' : 'list'
    patchParams({ view: next === 'review' ? next : '' })
    document.getElementById(`${tabsId}-${next}`)?.focus()
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  let body
  if (data.isLoading) {
    body = <ListSkeleton />
  } else if (data.bucketsFailed || (data.isError && contracts.length === 0)) {
    body = <QueryError what="your contracts" onRetry={data.retry} />
  } else if (buckets.length === 0) {
    body = (
      <div className="rounded-card bg-surface shadow-card">
        <EmptyState
          action={
            <Link to="/settings/buckets" className="font-bold text-action-text underline">
              Create a bucket
            </Link>
          }
        >
          Buckets keep contracts apart, like Household and Business. Create one to start.
        </EmptyState>
      </div>
    )
  } else if (contracts.length === 0) {
    body = (
      <div className="rounded-card bg-surface shadow-card">
        <EmptyState
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => setAdding(true)}>Add your first contract</Button>
              <Link
                to="/import"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border-[1.5px] border-field-border bg-surface px-6 text-body font-bold text-ink hover:bg-ground-deep"
              >
                <Icon icon={Upload} />
                Import from a file
              </Link>
            </div>
          }
        >
          No contracts {scopeName ? `in ${scopeName} ` : ''}yet. Add your first one.
        </EmptyState>
      </div>
    )
  } else if (view === 'review') {
    body = (
      <ReviewTab
        contracts={contracts}
        duplicates={duplicates}
        today={today}
        bucketName={bucketName}
        bucketColor={bucketColor}
        onOpen={setOpen}
        onMarkUnique={(sub) => void setDuplicateMark(fromSubscription(sub), true)}
        onAutoResolveGroup={resolveGroup}
        onAutoResolveAll={resolveAll}
        onDeleteDuplicate={deleteSubscription}
        onResetMarks={() => void resetMarks()}
      />
    )
  } else if (visible.length === 0) {
    body = (
      <div className="rounded-card bg-surface shadow-card">
        <EmptyState
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        >
          Nothing matches {filters.q.trim() ? `"${filters.q.trim()}"` : 'these filters'}.
        </EmptyState>
      </div>
    )
  } else {
    body = (
      <ContractList
        groups={groups}
        today={today}
        sort={sort}
        onSort={toggleSort}
        bucketColor={bucketColor}
        bucketName={bucketName}
        duplicateIds={duplicateIds}
        selected={selected}
        onToggle={toggleSelected}
        onOpen={setOpen}
        onDelete={(c) => setDeletion(deleteRequest(c))}
        onSetDuplicateMark={(c, ignored) => void setDuplicateMark(c, ignored)}
      />
    )
  }

  const hasContracts = !data.isLoading && contracts.length > 0
  const bulk = bulkFieldsFor(visibleSelected)

  return (
    <div className={clsx('space-y-3', selected && 'pb-32 lg:pb-0')}>
      <div className="flex items-center justify-between gap-3">
        {hasContracts ? (
          <div role="tablist" aria-label="Contracts view" onKeyDown={onTabKey} className="flex flex-1 gap-6 border-b border-hairline">
            {(['list', 'review'] as const).map((v) => (
              <button
                key={v}
                id={`${tabsId}-${v}`}
                type="button"
                role="tab"
                aria-selected={view === v}
                aria-controls={`${tabsId}-panel`}
                tabIndex={view === v ? 0 : -1}
                onClick={() => {
                  if (v === 'review') setSelected(null)
                  patchParams({ view: v === 'review' ? v : '' })
                }}
                className={clsx(
                  '-mb-px min-h-11 min-w-11 border-b-[3px] px-1 text-body font-extrabold',
                  view === v ? 'border-ink text-ink' : 'border-transparent text-ink-soft hover:text-ink',
                )}
              >
                {v === 'list' ? 'List' : 'Review'}
                {v === 'review' && reviewCount > 0 ? (
                  <span className="num ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-caption text-warning">
                    {reviewCount}
                    <span className="sr-only"> to check</span>
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
        <div className="ml-auto hidden items-center gap-2 lg:max-xl:flex">{actions}</div>
      </div>

      {message ? (
        <Notice
          variant={message.ok ? 'success' : 'danger'}
          action={
            <div className="flex items-center gap-1">
              {message.undo ? (
                <Button variant="ghost" size="sm" onClick={message.undo}>
                  Undo
                </Button>
              ) : null}
              <IconButton aria-label="Dismiss message" onClick={() => setMessage(null)} className="-my-2">
                <Icon icon={X} />
              </IconButton>
            </div>
          }
        >
          {message.text}
        </Notice>
      ) : null}

      {data.isError && !data.bucketsFailed && contracts.length > 0 ? (
        <QueryError what="some of your contracts" onRetry={data.retry} />
      ) : null}

      <div
        id={`${tabsId}-panel`}
        role={hasContracts ? 'tabpanel' : undefined}
        aria-labelledby={hasContracts ? `${tabsId}-${view}` : undefined}
        className="space-y-3"
      >
        {hasContracts && view === 'list' ? (
          <>
            <div className="flex flex-col gap-3 xl:flex-row xl:items-start">
              <SegmentedControl
                label="Kind of contract"
                value={filters.kind}
                options={KIND_OPTIONS}
                onChange={(kind) => setFilters({ kind })}
                className="w-full shrink-0 self-start md:w-auto [&>button]:flex-1 max-sm:[&>button]:px-2"
              />
              <ListFilterBar
                search={filters.q}
                onSearchChange={(q) => setFilters({ q })}
                searchPlaceholder="Search list"
                onOpenFilters={() => setFiltersOpen(true)}
                chips={chips}
                className="w-full min-w-0 xl:flex-1"
              />
            </div>
            <p role="status" className="px-1 text-caption text-ink-muted">
              {filtered
                ? `Showing ${visible.length} of ${plural(contracts.length, 'contract')}`
                : plural(contracts.length, 'contract')}
              {data.isFetching ? ' · Updating…' : ''}
            </p>
          </>
        ) : null}
        {body}
      </div>

      {selected && view === 'list' && hasContracts ? (
        <BulkBar
          visibleSelected={visibleSelected.length}
          hiddenSelected={hiddenSelected}
          visibleCount={visible.length}
          onToggleAll={toggleAllVisible}
          onDeselectHidden={() => setSelected(new Set(visibleSelected.map((c) => c.key)))}
          onEdit={() => setBulkEdit(true)}
          onDelete={deleteSelected}
          onDone={() => setSelected(null)}
        />
      ) : null}

      {open ? (
        <ContractSheet
          bucketId={open.bucketId}
          kind={open.kind}
          contractId={open.id}
          onClose={closeSheet}
          onSaved={closeSheet}
        />
      ) : null}

      {adding ? (
        <AddContractSheet
          bucketId={bucketId === 'all' ? undefined : bucketId}
          onClose={() => {
            setAdding(false)
            void refresh()
          }}
        />
      ) : null}

      {filtersOpen ? (
        <FiltersSheet
          contracts={contracts}
          value={filters}
          resultCount={visible.length}
          onChange={setFilters}
          onClose={() => setFiltersOpen(false)}
        />
      ) : null}

      {bulkEdit ? (
        <BulkEditModal
          count={visibleSelected.length}
          excludedCount={hiddenSelected}
          fields={bulk.fields}
          note={bulk.note}
          onApply={applyBulk}
          onCancel={() => setBulkEdit(false)}
        />
      ) : null}

      {deletion ? (
        <DeleteDialog
          request={deletion}
          onChanged={() => void refresh()}
          onDone={(summary) => {
            setDeletion(null)
            if (!summary) return
            setSelected((prev) => {
              if (!prev) return prev
              const next = new Set(prev)
              summary.deletedKeys.forEach((key) => next.delete(key))
              return next.size > 0 ? next : null
            })
            setMessage({ ok: summary.ok, text: summary.text })
          }}
        />
      ) : null}
    </div>
  )
}
