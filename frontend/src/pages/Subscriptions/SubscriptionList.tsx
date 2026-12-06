/**
 * Subscription list page — shown after selecting a bucket.
 * Provides CRUD, CSV import, and duplicate detection with auto-resolve.
 */

import { useState, useMemo, useEffect, useId } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Trash2,
  Pencil,
  Upload,
  AlertTriangle,
  CopyX,
  ListChecks,
  X,
  User,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import { bucketsApi } from '../../api/buckets'
import { pickLoser, type ResolveStrategy } from '../../utils/duplicates'
import ProviderLogo from '../../components/ProviderLogo'
import IntervalBadge from '../../components/IntervalBadge'
import CurrencyDisplay from '../../components/CurrencyDisplay'
import ConfirmDialog from '../../components/ConfirmDialog'
import DuplicatesPanel, { type DuplicateGroup } from '../../components/DuplicatesPanel'
import BucketTabs from '../../components/BucketTabs'
import BulkEditModal, { type BulkEditField } from '../../components/BulkEditModal'
import ListFilterBar from '../../components/ListFilterBar'
import QueryError from '../../components/QueryError'
import SubscriptionForm from './SubscriptionForm'
import CsvImport from './CsvImport'
import type { Subscription } from '../../types'
import { INTERVAL_LABELS } from '../../types'

const BULK_FIELDS: BulkEditField[] = [
  { key: 'name', label: 'Name', type: 'text', nullable: false },
  { key: 'provider_name', label: 'Provider', type: 'text', nullable: false },
  {
    key: 'recurring_interval',
    label: 'Billing interval',
    type: 'select',
    options: Object.entries(INTERVAL_LABELS).map(([value, label]) => ({ value, label })),
    nullable: false,
  },
  { key: 'recurring_date', label: 'Last payment date', type: 'date' },
  { key: 'end_date', label: 'End date', type: 'date' },
  { key: 'amount', label: 'Amount', type: 'number', nullable: false, step: '0.01', min: 0 },
  { key: 'currency', label: 'Currency', type: 'text', nullable: false },
  { key: 'category_name', label: 'Category', type: 'text' },
  { key: 'owner_name', label: 'Owner', type: 'text' },
]

type SortKey = 'name' | 'amount'

interface Notice {
  tone: 'success' | 'error'
  text: string
  action?: { label: string; run: () => void }
}

/** A delete applied to several subscriptions; stays open with the remaining rows on partial failure. */
interface BatchDelete {
  title: string
  message: string
  confirmLabel: string
  subs: Subscription[]
  total: number
  deleted: number
  error: string | null
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

export default function SubscriptionList() {
  const { bucketId } = useParams<{ bucketId: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const duplicatesId = useId()

  // ── UI state ──────────────────────────────────────────────────────────────
  const [showForm, setShowForm] = useState(false)
  const [editSub, setEditSub] = useState<Subscription | null>(null)
  const [deleteSub, setDeleteSub] = useState<Subscription | null>(null)
  const [showImport, setShowImport] = useState(false)
  const [showDuplicates, setShowDuplicates] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(null)

  /** Bulk-edit "select mode" — checkboxes replace click-to-edit on rows. */
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showBulkEdit, setShowBulkEdit] = useState(false)

  /** Batch delete (auto-resolve or bulk delete), with progress and partial-failure state. */
  const [batch, setBatch] = useState<BatchDelete | null>(null)
  const [batchBusy, setBatchBusy] = useState(false)

  /** List filters — search matches Name/Provider; selects are exact-match AND. */
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [ownerFilter, setOwnerFilter] = useState('')
  const [intervalFilter, setIntervalFilter] = useState('')

  // ── Data fetching ─────────────────────────────────────────────────────────
  const { data: bucket } = useQuery({
    queryKey: ['bucket', bucketId],
    queryFn: () => bucketsApi.get(bucketId!),
    enabled: !!bucketId,
  })

  const {
    data: subs = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['subscriptions', bucketId],
    queryFn: () => subscriptionsApi.list(bucketId!),
    enabled: !!bucketId,
  })

  // ── Filters and sorting ───────────────────────────────────────────────────
  // Option lists are derived from what's actually in the bucket, so a filter
  // never offers a value that would return zero results.
  const categoryOptions = useMemo(
    () => [...new Set(subs.map((s) => s.category_name).filter((v): v is string => !!v))].sort(),
    [subs],
  )
  const ownerOptions = useMemo(
    () => [...new Set(subs.map((s) => s.owner_name).filter((v): v is string => !!v))].sort(),
    [subs],
  )
  const intervalOptions = useMemo(
    () => [...new Set(subs.map((s) => s.recurring_interval))].sort(),
    [subs],
  )

  const filtersActive = !!(search.trim() || categoryFilter || ownerFilter || intervalFilter)

  const visibleSubs = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = subs.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.provider_name?.toLowerCase().includes(q)) {
        return false
      }
      if (categoryFilter && s.category_name !== categoryFilter) return false
      if (ownerFilter && s.owner_name !== ownerFilter) return false
      if (intervalFilter && s.recurring_interval !== intervalFilter) return false
      return true
    })
    if (!sort) return filtered
    const direction = sort.dir === 'asc' ? 1 : -1
    return [...filtered].sort((a, b) => {
      const diff =
        sort.key === 'name'
          ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
          : a.amount - b.amount
      return diff * direction
    })
  }, [subs, search, categoryFilter, ownerFilter, intervalFilter, sort])

  // When navigated from the search page with a specific subscription ID,
  // open its edit modal once the list has loaded.
  useEffect(() => {
    const targetId = (location.state as { openSubscriptionId?: string } | null)?.openSubscriptionId
    if (!targetId || isLoading || subs.length === 0) return
    const match = subs.find((s) => s.id === targetId)
    if (match) {
      setEditSub(match)
      // Clear the state so back-navigation doesn't reopen the modal
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, subs, isLoading]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Selection (only rows that are visible under the current filters count) ─
  const visibleSelected = useMemo(
    () => visibleSubs.filter((s) => selectedIds.has(s.id)),
    [visibleSubs, selectedIds],
  )
  const visibleSelectedIds = useMemo(() => visibleSelected.map((s) => s.id), [visibleSelected])
  const hiddenSelectedCount = useMemo(() => {
    const visibleSet = new Set(visibleSubs.map((s) => s.id))
    return subs.filter((s) => selectedIds.has(s.id) && !visibleSet.has(s.id)).length
  }, [subs, visibleSubs, selectedIds])
  const allVisibleSelected =
    visibleSubs.length > 0 && visibleSelected.length === visibleSubs.length

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const exitSelectMode = () => {
    setSelectMode(false)
    setSelectedIds(new Set())
  }

  const toggleSelectVisible = () => {
    setSelectedIds(allVisibleSelected ? new Set() : new Set(visibleSubs.map((s) => s.id)))
  }

  const dropHiddenFromSelection = () => {
    setSelectedIds(new Set(visibleSelectedIds))
  }

  const clearFilters = () => {
    setSearch('')
    setCategoryFilter('')
    setOwnerFilter('')
    setIntervalFilter('')
  }

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    )
  }

  const ariaSort = (key: SortKey): 'none' | 'ascending' | 'descending' => {
    if (sort?.key !== key) return 'none'
    return sort.dir === 'asc' ? 'ascending' : 'descending'
  }

  const handleBulkApply = async (update: Record<string, string | number | null>) => {
    if (!bucketId || visibleSelectedIds.length === 0) return
    const count = visibleSelectedIds.length
    await subscriptionsApi.bulkUpdate(bucketId, visibleSelectedIds, update)
    qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
    setShowBulkEdit(false)
    exitSelectMode()
    setNotice({ tone: 'success', text: `Updated ${plural(count, 'subscription')}.` })
  }

  // ── Single delete ─────────────────────────────────────────────────────────
  const deleteMut = useMutation({
    mutationFn: (id: string) => subscriptionsApi.delete(bucketId!, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
      setDeleteSub(null)
    },
  })

  const closeDelete = () => {
    deleteMut.reset()
    setDeleteSub(null)
  }

  // ── Batch delete (auto-resolve and bulk delete share one runner) ─────────
  const runBatch = async () => {
    if (!batch || !bucketId) return
    setBatchBusy(true)
    let deleted = batch.deleted
    const failed: Subscription[] = []
    const reasons: string[] = []
    for (const sub of batch.subs) {
      try {
        await subscriptionsApi.delete(bucketId, sub.id)
        deleted += 1
      } catch (e) {
        failed.push(sub)
        reasons.push(`${sub.name}: ${errorMessage(e, 'could not be deleted')}`)
      }
    }
    qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
    setBatchBusy(false)

    if (failed.length === 0) {
      setBatch(null)
      setNotice({ tone: 'success', text: `Deleted ${plural(deleted, 'subscription')}.` })
      return
    }
    setBatch({
      ...batch,
      subs: failed,
      deleted,
      message: `${deleted} of ${batch.total} deleted. ${failed.length} remaining.`,
      confirmLabel: `Retry ${failed.length}`,
      error: `${failed.length} failed: ${reasons.join('; ')}.`,
    })
  }

  /** Closing a partly-finished batch reports what was and was not deleted. */
  const closeBatch = () => {
    if (batch && batch.deleted > 0 && batch.subs.length > 0) {
      setNotice({
        tone: 'error',
        text: `Deleted ${batch.deleted} of ${batch.total}. ${plural(batch.subs.length, 'subscription')} not deleted.`,
      })
    }
    setBatch(null)
  }

  const handleBulkDelete = () => {
    const n = visibleSelected.length
    if (n === 0) return
    setBatch({
      title: 'Delete selected subscriptions',
      message: `Delete ${plural(n, 'subscription')}? This cannot be undone.`,
      confirmLabel: `Delete ${n}`,
      subs: visibleSelected,
      total: n,
      deleted: 0,
      error: null,
    })
  }

  // ── Duplicate detection ───────────────────────────────────────────────────
  const duplicateGroups = useMemo<DuplicateGroup[]>(() => {
    const eligible = subs.filter((s) => !s.ignore_duplicate)
    const byName = new Map<string, Subscription[]>()
    for (const sub of eligible) {
      const key = sub.name.toLowerCase().trim()
      const group = byName.get(key) ?? []
      group.push(sub)
      byName.set(key, group)
    }
    return [...byName.entries()]
      .filter(([, g]) => g.length > 1)
      .map(([key, subscriptions]) => ({ key, subscriptions }))
  }, [subs])

  // O(1) membership lookup per row instead of re-scanning duplicateGroups
  // for every subscription on every render.
  const duplicateIds = useMemo(
    () => new Set(duplicateGroups.flatMap((g) => g.subscriptions.map((s) => s.id))),
    [duplicateGroups],
  )

  /**
   * Persisted server-side (subscriptions.ignore_duplicate) rather than in
   * localStorage — survives clearing browser data and is shared across
   * devices/users of the bucket.
   */
  const setIgnored = async (sub: Subscription, ignored: boolean) => {
    if (!bucketId) return
    await subscriptionsApi.setIgnoreDuplicate(bucketId, sub.id, ignored)
    qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
  }

  const handleUndoKeep = async (sub: Subscription) => {
    try {
      await setIgnored(sub, false)
      setNotice({ tone: 'success', text: `"${sub.name}" is back in duplicate detection.` })
    } catch (e) {
      setNotice({
        tone: 'error',
        text: `Could not undo for "${sub.name}". ${errorMessage(e, 'Try again.')}`,
      })
    }
  }

  const handleMarkUnique = async (sub: Subscription) => {
    try {
      await setIgnored(sub, true)
      setNotice({
        tone: 'success',
        text: `Marked "${sub.name}" as intentional. It is excluded from duplicate detection.`,
        action: { label: 'Undo', run: () => void handleUndoKeep(sub) },
      })
    } catch (e) {
      setNotice({
        tone: 'error',
        text: `Could not mark "${sub.name}" as intentional. ${errorMessage(e, 'Try again.')}`,
      })
    }
  }

  const ignoredCount = subs.filter((s) => s.ignore_duplicate).length

  /** Un-ignore every subscription currently excluded from duplicate detection. */
  const handleResetMarks = async () => {
    if (!bucketId) return
    const ignored = subs.filter((s) => s.ignore_duplicate)
    const results = await Promise.allSettled(
      ignored.map((s) => subscriptionsApi.setIgnoreDuplicate(bucketId, s.id, false)),
    )
    qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
    const failed = results.filter((r) => r.status === 'rejected').length
    if (failed === 0) {
      setNotice({ tone: 'success', text: `Reset ${plural(ignored.length, 'mark')}.` })
    } else {
      setNotice({
        tone: 'error',
        text: `Reset ${ignored.length - failed} of ${ignored.length} marks. ${failed} could not be reset.`,
      })
    }
  }

  /** Per-group auto-resolve: hand the loser to the existing single-confirm flow. */
  const handleAutoResolveGroup = (group: DuplicateGroup, strategy: ResolveStrategy) => {
    setDeleteSub(pickLoser(group.subscriptions as [Subscription, Subscription], strategy))
  }

  /** Global auto-resolve: compute the losers of all 2-item groups and confirm in one dialog. */
  const handleAutoResolveAll = (strategy: ResolveStrategy) => {
    const pairs = duplicateGroups.filter((g) => g.subscriptions.length === 2)
    const losers = pairs.map((g) =>
      pickLoser(g.subscriptions as [Subscription, Subscription], strategy),
    )
    if (losers.length === 0) return
    const skipped = duplicateGroups.length - pairs.length
    const keep = strategy === 'newer' ? 'most recently created' : 'highest-priced'
    setBatch({
      title: 'Auto-resolve duplicates',
      message:
        `Delete ${plural(losers.length, 'subscription')}, keeping the ${keep} entry in each pair? This cannot be undone.` +
        (skipped > 0
          ? ` ${plural(skipped, 'group')} with three or more entries will not be changed.`
          : ''),
      confirmLabel: `Delete ${losers.length}`,
      subs: losers,
      total: losers.length,
      deleted: 0,
      error: null,
    })
  }

  if (!bucketId) return null

  const hasDuplicates = duplicateGroups.length > 0
  const deleteDetails = deleteSub
    ? [deleteSub.provider_name, `${formatMoney(deleteSub.amount, deleteSub.currency)} ${INTERVAL_LABELS[deleteSub.recurring_interval].toLowerCase()}`]
        .filter(Boolean)
        .join(', ')
    : ''

  return (
    <div className="space-y-5">
      {/* ── Breadcrumb + action bar ────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-gray-500">
          <button
            type="button"
            onClick={() => navigate('/buckets')}
            className="hover:text-blue-700 transition"
          >
            Buckets
          </button>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-gray-800" aria-current="page">
            {bucket?.name ?? '…'}
          </span>
        </nav>

        <BucketTabs bucketId={bucketId} />

        <div className="flex items-center gap-2 flex-wrap">
          {/* Duplicate indicator */}
          {hasDuplicates && (
            <button
              type="button"
              onClick={() => setShowDuplicates((v) => !v)}
              aria-expanded={showDuplicates}
              aria-controls={duplicatesId}
              className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border transition ${
                showDuplicates
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <AlertTriangle size={14} aria-hidden="true" />
              {duplicateGroups.length} duplicate group{duplicateGroups.length !== 1 ? 's' : ''}
              <span className="text-xs opacity-60" aria-hidden="true">{showDuplicates ? '▲' : '▼'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            aria-pressed={selectMode}
            className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg border transition ${
              selectMode
                ? 'bg-blue-50 border-blue-300 text-blue-800'
                : 'border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <ListChecks size={15} aria-hidden="true" />
            Select
          </button>
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="flex items-center gap-2 border border-gray-200 text-gray-700 text-sm px-3 py-2 rounded-lg hover:bg-gray-50 transition"
          >
            <Upload size={15} aria-hidden="true" />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition"
          >
            <Plus size={15} aria-hidden="true" />
            Add subscription
          </button>
        </div>
      </div>

      {/* ── Result of the last action ─────────────────────────────────────── */}
      {notice && (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${
            notice.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span className="min-w-0">{notice.text}</span>
          <div className="flex items-center gap-3 shrink-0">
            {notice.action && (
              <button
                type="button"
                onClick={notice.action.run}
                className="font-medium underline underline-offset-2 hover:no-underline"
              >
                {notice.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
              className="p-1 rounded hover:bg-black/5"
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* ── Filters ───────────────────────────────────────────────────────── */}
      <ListFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name or provider…"
        selects={[
          { key: 'category', label: 'Category', value: categoryFilter, options: categoryOptions, onChange: setCategoryFilter },
          { key: 'owner', label: 'Owner', value: ownerFilter, options: ownerOptions, onChange: setOwnerFilter },
          { key: 'interval', label: 'Interval', value: intervalFilter, options: intervalOptions, onChange: setIntervalFilter },
        ]}
      />

      {/* ── Bulk-select bar ──────────────────────────────────────────────── */}
      {selectMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5">
          <span role="status" className="text-sm text-blue-900">
            {visibleSelected.length} selected
            {hiddenSelectedCount > 0 && (
              <span className="text-blue-800"> · {hiddenSelectedCount} hidden by filters</span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {hiddenSelectedCount > 0 && (
              <button
                type="button"
                onClick={dropHiddenFromSelection}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-blue-300 text-blue-800 hover:bg-blue-100 transition"
              >
                Deselect hidden
              </button>
            )}
            <button
              type="button"
              onClick={toggleSelectVisible}
              disabled={visibleSubs.length === 0}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-blue-300 text-blue-800 hover:bg-blue-100 disabled:opacity-50 transition"
            >
              {allVisibleSelected ? 'Clear selection' : 'Select all visible'}
            </button>
            <button
              type="button"
              onClick={() => setShowBulkEdit(true)}
              disabled={visibleSelected.length === 0}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <Pencil size={13} aria-hidden="true" />
              Edit selected
            </button>
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={visibleSelected.length === 0}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50 transition"
            >
              <Trash2 size={13} aria-hidden="true" />
              Delete selected
            </button>
            <button
              type="button"
              onClick={exitSelectMode}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition"
            >
              <X size={13} aria-hidden="true" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── Duplicates panel ──────────────────────────────────────────────── */}
      {hasDuplicates && (
        <div
          id={duplicatesId}
          hidden={!showDuplicates}
          className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <CopyX size={16} className="text-amber-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-amber-900">Duplicate subscriptions</h2>
              {batchBusy && (
                <span role="status" className="text-xs text-amber-800 animate-pulse">
                  Deleting…
                </span>
              )}
            </div>
            {ignoredCount > 0 && (
              <button
                type="button"
                onClick={handleResetMarks}
                className="text-xs text-amber-800 hover:text-amber-900 underline underline-offset-2 transition"
              >
                Reset marks ({ignoredCount})
              </button>
            )}
          </div>

          <DuplicatesPanel
            groups={duplicateGroups}
            onMarkUnique={handleMarkUnique}
            onAutoResolveGroup={handleAutoResolveGroup}
            onAutoResolveAll={handleAutoResolveAll}
            onDelete={(sub) => setDeleteSub(sub)}
          />
        </div>
      )}

      {/* ── Subscription list ─────────────────────────────────────────────── */}
      {isLoading ? (
        <div
          role="status"
          aria-busy="true"
          className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100"
        >
          <span className="sr-only">Loading subscriptions…</span>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 h-[70px]" aria-hidden="true">
              <div className="w-[38px] h-[38px] rounded-lg bg-gray-100 animate-pulse" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/3 rounded bg-gray-100 animate-pulse" />
                <div className="h-3 w-1/4 rounded bg-gray-100 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <QueryError what="subscriptions" onRetry={() => refetch()} />
      ) : subs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 py-12 px-4 text-center">
          <p className="text-gray-700 text-sm">No subscriptions in this bucket yet.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition"
            >
              <Plus size={15} aria-hidden="true" />
              Add your first subscription
            </button>
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="flex items-center gap-2 border border-gray-200 text-gray-700 text-sm px-4 py-2 rounded-lg hover:bg-gray-50 transition"
            >
              <Upload size={15} aria-hidden="true" />
              Import CSV
            </button>
          </div>
        </div>
      ) : visibleSubs.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 py-12 px-4 text-center">
          <p className="text-gray-700 text-sm">
            No matches
            {search.trim() ? ` for "${search.trim()}"` : ''}
            {filtersActive ? ' with the current filters' : ''}.
          </p>
          {filtersActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 text-sm px-4 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div role="table" aria-label="Subscriptions" className="bg-white rounded-2xl border border-gray-200">
          <div
            role="row"
            className="hidden md:flex items-center gap-3 px-4 py-2 bg-gray-50 border-b border-gray-100 rounded-t-2xl text-xs font-medium text-gray-600"
          >
            <div role="columnheader" aria-sort={ariaSort('name')} className="flex-1 min-w-0">
              <button
                type="button"
                onClick={() => toggleSort('name')}
                className="inline-flex items-center gap-1 hover:text-gray-900 transition"
              >
                Name
                <SortIcon active={sort?.key === 'name' ? sort.dir : null} />
              </button>
            </div>
            <div role="columnheader" aria-sort={ariaSort('amount')} className="min-w-[7rem] text-right">
              <button
                type="button"
                onClick={() => toggleSort('amount')}
                className="inline-flex items-center gap-1 hover:text-gray-900 transition"
              >
                <SortIcon active={sort?.key === 'amount' ? sort.dir : null} />
                Amount
              </button>
            </div>
          </div>

          <div className="divide-y divide-gray-100">
            {visibleSubs.map((sub) => {
              const isDuplicateCandidate = duplicateIds.has(sub.id)
              const isMarkedUnique = sub.ignore_duplicate
              const endDateExpired = sub.end_date != null && sub.end_date <= todayIso()

              return (
                <div
                  key={sub.id}
                  role="row"
                  onClick={() => (selectMode ? toggleSelected(sub.id) : setEditSub(sub))}
                  className={`flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition cursor-pointer${
                    isDuplicateCandidate ? ' border-l-2 border-l-amber-300' : ''
                  }`}
                >
                  <div role="cell" className="flex items-start gap-3 flex-1 min-w-0">
                    {/* Checkbox (select mode) or logo */}
                    {selectMode ? (
                      <input
                        type="checkbox"
                        checked={selectedIds.has(sub.id)}
                        onChange={() => toggleSelected(sub.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={sub.name}
                        className="shrink-0 mt-2.5 h-4 w-4"
                      />
                    ) : (
                      <div className="shrink-0 mt-0.5" aria-hidden="true">
                        <ProviderLogo name={sub.provider_name} imageUrl={sub.image_url} size={38} />
                      </div>
                    )}

                    {/* All text content */}
                    <div className="flex-1 min-w-0">
                      {/* Row 1 — Name + Amount */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-1.5">
                          {selectMode ? (
                            <p className="font-medium text-gray-800 truncate leading-snug">{sub.name}</p>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                setEditSub(sub)
                              }}
                              className="font-medium text-gray-800 truncate leading-snug text-left hover:text-blue-700 transition"
                            >
                              {sub.name}
                            </button>
                          )}
                          {isMarkedUnique && (
                            <span
                              className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full shrink-0"
                              title="Marked as intentional — excluded from duplicate detection"
                            >
                              ✓ kept
                            </span>
                          )}
                        </div>

                        {/* Amount — always top-right, fixed column */}
                        <div className="text-right shrink-0 ml-2 min-w-[7rem]">
                          <CurrencyDisplay
                            amount={sub.amount}
                            currency={sub.currency}
                            className="font-semibold text-gray-800 text-sm"
                          />
                          <p className="text-xs text-gray-500 mt-0.5 whitespace-nowrap">
                            {sub.recurring_date ? `Last payment ${sub.recurring_date}` : 'No payment date'}
                          </p>
                        </div>
                      </div>

                      {/* Row 2 — Meta badges + interval + action buttons */}
                      <div
                        className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mt-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Left: provider / category / owner / end-date / interval */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {sub.provider_name && (
                            <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                              {sub.provider_name}
                            </span>
                          )}
                          {sub.category_name && (
                            <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                              {sub.category_name}
                            </span>
                          )}
                          {sub.owner_name && (
                            <span className="inline-flex items-center gap-1 text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                              <User size={11} aria-hidden="true" />
                              {sub.owner_name}
                            </span>
                          )}
                          {sub.end_date && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full border ${
                                endDateExpired
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-blue-50 text-blue-800 border-blue-200'
                              }`}
                            >
                              {endDateExpired ? 'Ended' : 'Ends'} {sub.end_date}
                            </span>
                          )}
                          <IntervalBadge interval={sub.recurring_interval} />
                        </div>

                        {/* Right: edit / delete */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setEditSub(sub)
                            }}
                            aria-label={`Edit ${sub.name}`}
                            title="Edit"
                            className="p-2.5 text-gray-500 hover:text-blue-700 rounded-lg transition"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              deleteMut.reset()
                              setDeleteSub(sub)
                            }}
                            aria-label={`Delete ${sub.name}`}
                            title="Delete"
                            className="p-2.5 text-gray-500 hover:text-red-700 rounded-lg transition"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Modals ────────────────────────────────────────────────────────── */}
      {(showForm || editSub) && (
        <SubscriptionForm
          bucketId={bucketId}
          subscription={editSub ?? undefined}
          onClose={() => { setShowForm(false); setEditSub(null) }}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
            setShowForm(false)
            setEditSub(null)
          }}
        />
      )}

      {showImport && (
        <CsvImport
          bucketId={bucketId}
          bucketName={bucket?.name ?? ''}
          existingNames={subs.map((s) => s.name)}
          onClose={() => setShowImport(false)}
          onImported={() => {
            qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
          }}
        />
      )}

      {/* Single-entry delete confirm (also used for per-group auto-resolve) */}
      {deleteSub && (
        <ConfirmDialog
          title="Delete subscription"
          message={`Delete "${deleteSub.name}"${deleteDetails ? ` (${deleteDetails})` : ''}? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          pending={deleteMut.isPending}
          error={
            deleteMut.isError
              ? errorMessage(deleteMut.error, 'Could not delete the subscription. Try again.')
              : null
          }
          onConfirm={() => deleteMut.mutate(deleteSub.id)}
          onCancel={closeDelete}
        />
      )}

      {/* Batch delete confirm (auto-resolve and bulk delete) */}
      {batch && (
        <ConfirmDialog
          title={batch.title}
          message={batch.message}
          confirmLabel={batch.confirmLabel}
          danger
          pending={batchBusy}
          error={batch.error}
          onConfirm={runBatch}
          onCancel={closeBatch}
        />
      )}

      {showBulkEdit && (
        <BulkEditModal
          count={visibleSelected.length}
          excludedCount={hiddenSelectedCount}
          fields={BULK_FIELDS}
          onApply={handleBulkApply}
          onCancel={() => setShowBulkEdit(false)}
        />
      )}
    </div>
  )
}

function SortIcon({ active }: { active: 'asc' | 'desc' | null }) {
  if (active === 'asc') return <ArrowUp size={12} aria-hidden="true" />
  if (active === 'desc') return <ArrowDown size={12} aria-hidden="true" />
  return <ArrowUpDown size={12} className="opacity-50" aria-hidden="true" />
}
