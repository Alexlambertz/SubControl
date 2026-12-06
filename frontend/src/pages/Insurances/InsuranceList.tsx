/**
 * Insurance list page — shown after selecting a bucket's "Insurances" tab.
 * Provides CRUD, mirroring SubscriptionList's structure (without duplicate
 * detection, which doesn't apply here).
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, Pencil, Shield, Paperclip, ListChecks, X, User } from 'lucide-react'
import { insurancesApi } from '../../api/insurances'
import { bucketsApi } from '../../api/buckets'
import IntervalBadge from '../../components/IntervalBadge'
import CurrencyDisplay from '../../components/CurrencyDisplay'
import ConfirmDialog from '../../components/ConfirmDialog'
import BucketTabs from '../../components/BucketTabs'
import BulkEditModal, { type BulkEditField } from '../../components/BulkEditModal'
import ListFilterBar from '../../components/ListFilterBar'
import QueryError from '../../components/QueryError'
import InsuranceForm from './InsuranceForm'
import type { Insurance } from '../../types'
import { INTERVAL_LABELS } from '../../types'

const BULK_FIELDS: BulkEditField[] = [
  { key: 'name', label: 'Name', type: 'text', nullable: false },
  { key: 'insurer', label: 'Insurer', type: 'text', nullable: false },
  { key: 'policy_number', label: 'Policy number', type: 'text' },
  {
    key: 'recurring_interval',
    label: 'Premium interval',
    type: 'select',
    options: Object.entries(INTERVAL_LABELS).map(([value, label]) => ({ value, label })),
    nullable: false,
  },
  { key: 'recurring_date', label: 'Last payment date', type: 'date' },
  { key: 'end_date', label: 'End date', type: 'date' },
  { key: 'amount', label: 'Amount', type: 'number', nullable: false },
  { key: 'currency', label: 'Currency', type: 'text', nullable: false },
  { key: 'category_name', label: 'Category', type: 'text' },
  { key: 'owner_name', label: 'Owner', type: 'text' },
  { key: 'notes', label: 'Notes', type: 'text' },
]

/** Calendar date in the user's local timezone, as YYYY-MM-DD. */
function localIsoDate(d: Date = new Date()): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback
}

const BADGE = 'inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full'

export default function InsuranceList() {
  const { bucketId } = useParams<{ bucketId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [showForm, setShowForm] = useState(false)
  const [editInsurance, setEditInsurance] = useState<Insurance | null>(null)
  const [deleteInsurance, setDeleteInsurance] = useState<Insurance | null>(null)

  /** Bulk-edit "select mode" — checkboxes replace click-to-edit on rows. */
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showBulkEdit, setShowBulkEdit] = useState(false)
  const selectAllRef = useRef<HTMLInputElement>(null)

  const { data: bucket } = useQuery({
    queryKey: ['bucket', bucketId],
    queryFn: () => bucketsApi.get(bucketId!),
    enabled: !!bucketId,
  })

  const {
    data: insurances = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['insurances', bucketId],
    queryFn: () => insurancesApi.list(bucketId!),
    enabled: !!bucketId,
  })

  // ── Filters ───────────────────────────────────────────────────────────────
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [ownerFilter, setOwnerFilter] = useState('')
  const [intervalFilter, setIntervalFilter] = useState('')

  const categoryOptions = useMemo(
    () => [...new Set(insurances.map((i) => i.category_name).filter((v): v is string => !!v))].sort(),
    [insurances],
  )
  const ownerOptions = useMemo(
    () => [...new Set(insurances.map((i) => i.owner_name).filter((v): v is string => !!v))].sort(),
    [insurances],
  )
  const intervalOptions = useMemo(
    () => [...new Set(insurances.map((i) => i.recurring_interval))].sort(),
    [insurances],
  )

  const filteredInsurances = useMemo(() => {
    const q = search.trim().toLowerCase()
    return insurances.filter((i) => {
      if (q && !i.name.toLowerCase().includes(q) && !i.insurer.toLowerCase().includes(q)) {
        return false
      }
      if (categoryFilter && i.category_name !== categoryFilter) return false
      if (ownerFilter && i.owner_name !== ownerFilter) return false
      if (intervalFilter && i.recurring_interval !== intervalFilter) return false
      return true
    })
  }, [insurances, search, categoryFilter, ownerFilter, intervalFilter])

  const visibleSelectedCount = filteredInsurances.filter((i) => selectedIds.has(i.id)).length
  const allVisibleSelected =
    filteredInsurances.length > 0 && visibleSelectedCount === filteredInsurances.length
  const hiddenSelectedCount = selectedIds.size - visibleSelectedCount

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = visibleSelectedCount > 0 && !allVisibleSelected
    }
  }, [visibleSelectedCount, allVisibleSelected])

  const deleteMut = useMutation({
    mutationFn: (id: string) => insurancesApi.delete(bucketId!, id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['insurances', bucketId] })
      setDeleteInsurance(null)
    },
  })

  const openDelete = (ins: Insurance) => {
    deleteMut.reset()
    setDeleteInsurance(ins)
  }

  const closeForm = () => {
    qc.invalidateQueries({ queryKey: ['insurances', bucketId] })
    setShowForm(false)
    setEditInsurance(null)
  }

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const i of filteredInsurances) {
        if (allVisibleSelected) next.delete(i.id)
        else next.add(i.id)
      }
      return next
    })
  }

  const exitSelectMode = () => {
    setSelectMode(false)
    setSelectedIds(new Set())
  }

  // Changing a filter drops the selection so bulk edits never reach rows the user cannot see.
  const withSelectionReset = (set: (value: string) => void) => (value: string) => {
    set(value)
    setSelectedIds(new Set())
  }
  const setSearchAndReset = withSelectionReset(setSearch)
  const setCategoryAndReset = withSelectionReset(setCategoryFilter)
  const setOwnerAndReset = withSelectionReset(setOwnerFilter)
  const setIntervalAndReset = withSelectionReset(setIntervalFilter)

  const clearFilters = () => {
    setSearchAndReset('')
    setCategoryAndReset('')
    setOwnerAndReset('')
    setIntervalAndReset('')
  }

  // Bulk edit only touches rows the user can currently see.
  const handleBulkApply = async (update: Record<string, string | number | null>) => {
    if (!bucketId) return
    const ids = filteredInsurances.filter((i) => selectedIds.has(i.id)).map((i) => i.id)
    await insurancesApi.bulkUpdate(bucketId, ids, update)
    qc.invalidateQueries({ queryKey: ['insurances', bucketId] })
    setShowBulkEdit(false)
    exitSelectMode()
  }

  if (!bucketId) return null

  const todayIso = localIsoDate()

  return (
    <div className="space-y-5">
      {/* ── Breadcrumb + action bar ────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-gray-500">
          <button onClick={() => navigate('/buckets')} className="hover:text-blue-600 transition">
            Buckets
          </button>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-gray-800" aria-current="page">
            {bucket?.name ?? '…'}
          </span>
        </nav>

        <BucketTabs bucketId={bucketId} />

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            aria-pressed={selectMode}
            className={`flex items-center gap-2 text-sm px-3 py-2 rounded-lg border transition ${
              selectMode
                ? 'bg-blue-50 border-blue-300 text-blue-700'
                : 'border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <ListChecks size={15} aria-hidden="true" />
            Select
          </button>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition"
          >
            <Plus size={15} aria-hidden="true" />
            Add insurance
          </button>
        </div>
      </div>

      {/* ── Filters ───────────────────────────────────────────────────────── */}
      <ListFilterBar
        search={search}
        onSearchChange={setSearchAndReset}
        searchPlaceholder="Search name or insurer…"
        selects={[
          { key: 'category', label: 'Category', value: categoryFilter, options: categoryOptions, onChange: setCategoryAndReset },
          { key: 'owner', label: 'Owner', value: ownerFilter, options: ownerOptions, onChange: setOwnerAndReset },
          { key: 'interval', label: 'Interval', value: intervalFilter, options: intervalOptions, onChange: setIntervalAndReset },
        ]}
      />

      {insurances.length > 0 && !isError && (
        <p role="status" className="text-xs text-gray-500">
          Showing {filteredInsurances.length} of {insurances.length} insurances
        </p>
      )}

      {/* ── Bulk-select bar ──────────────────────────────────────────────── */}
      {selectMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-blue-800 cursor-pointer">
              <input
                ref={selectAllRef}
                type="checkbox"
                checked={allVisibleSelected}
                disabled={filteredInsurances.length === 0}
                onChange={toggleAllVisible}
                className="h-4 w-4"
              />
              Select all visible
            </label>
            <span className="text-sm text-blue-800" role="status">
              {visibleSelectedCount} selected
              {hiddenSelectedCount > 0 ? ` (${hiddenSelectedCount} hidden by filters)` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBulkEdit(true)}
              disabled={visibleSelectedCount === 0}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <Pencil size={13} aria-hidden="true" />
              Edit selected
            </button>
            <button
              type="button"
              onClick={exitSelectMode}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition"
            >
              <X size={13} aria-hidden="true" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── Insurance list ─────────────────────────────────────────────────── */}
      {isError ? (
        <QueryError what="insurances" onRetry={() => refetch()} />
      ) : isLoading ? (
        <div
          role="status"
          aria-busy="true"
          className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100"
        >
          <span className="sr-only">Loading insurances…</span>
          {[0, 1, 2].map((n) => (
            <div key={n} aria-hidden="true" className="flex items-start gap-3 px-4 py-3">
              <div className="shrink-0 w-[38px] h-[38px] rounded-lg bg-gray-100 animate-pulse" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-4 w-1/2 rounded bg-gray-100 animate-pulse" />
                <div className="h-3 w-1/3 rounded bg-gray-100 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : insurances.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 py-12 text-center">
          <p className="text-gray-600 text-sm mb-4">No insurances in this bucket yet.</p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="inline-flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition"
          >
            <Plus size={15} aria-hidden="true" />
            Add your first insurance
          </button>
        </div>
      ) : filteredInsurances.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 py-12 text-center">
          <p className="text-gray-600 text-sm mb-4">No insurances match your filters.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="text-sm px-4 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
          {filteredInsurances.map((ins) => {
            const endDateExpired = ins.end_date != null && ins.end_date <= todayIso

            return (
              <li
                key={ins.id}
                onClick={() => (selectMode ? toggleSelected(ins.id) : setEditInsurance(ins))}
                className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition cursor-pointer"
              >
                {/* Checkbox (select mode) or icon */}
                {selectMode ? (
                  <input
                    type="checkbox"
                    aria-label={`Select ${ins.name}`}
                    checked={selectedIds.has(ins.id)}
                    onChange={() => toggleSelected(ins.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 mt-2.5 h-4 w-4"
                  />
                ) : (
                  <div aria-hidden="true" className="shrink-0 mt-0.5 w-[38px] h-[38px] rounded-lg bg-blue-50 flex items-center justify-center">
                    <Shield size={18} className="text-blue-600" />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  {/* Row 1 — Name + Amount */}
                  <div className="flex items-start justify-between gap-2">
                    {selectMode ? (
                      <p className="font-medium text-gray-800 truncate leading-snug min-w-0">{ins.name}</p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditInsurance(ins)}
                        className="font-medium text-gray-800 truncate leading-snug min-w-0 text-left hover:text-blue-700 hover:underline"
                      >
                        {ins.name}
                      </button>
                    )}
                    <div className="text-right shrink-0 ml-2">
                      <CurrencyDisplay
                        amount={ins.amount}
                        currency={ins.currency}
                        className="font-semibold text-gray-800 text-sm"
                      />
                      <p className="text-xs text-gray-600 mt-0.5 whitespace-nowrap">
                        {ins.recurring_date ?? '—'}
                      </p>
                    </div>
                  </div>

                  {/* Row 2 — Meta badges + action buttons */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mt-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`${BADGE} text-gray-700 bg-gray-100`}>{ins.insurer}</span>
                      {ins.category_name && (
                        <span className={`${BADGE} bg-gray-100 text-gray-700`}>
                          {ins.category_name}
                        </span>
                      )}
                      {ins.owner_name && (
                        <span className={`${BADGE} bg-violet-50 text-violet-700`}>
                          <User size={11} aria-hidden="true" />
                          {ins.owner_name}
                        </span>
                      )}
                      {ins.end_date && (
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full border ${
                            endDateExpired
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}
                        >
                          {endDateExpired ? 'Ended' : 'Ends'} {ins.end_date}
                        </span>
                      )}
                      {ins.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs text-gray-600">
                          <Paperclip size={11} aria-hidden="true" />
                          <span>{ins.attachments.length} {ins.attachments.length === 1 ? 'document' : 'documents'}</span>
                        </span>
                      )}
                      <IntervalBadge interval={ins.recurring_interval} />
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setEditInsurance(ins) }}
                        aria-label={`Edit ${ins.name}`}
                        title="Edit"
                        className="p-2.5 text-gray-500 hover:text-blue-700 rounded-lg transition"
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); openDelete(ins) }}
                        aria-label={`Delete ${ins.name}`}
                        title="Delete"
                        className="p-2.5 text-gray-500 hover:text-red-700 rounded-lg transition"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {/* ── Modals ────────────────────────────────────────────────────────── */}
      {(showForm || editInsurance) && (
        <InsuranceForm
          bucketId={bucketId}
          insurance={editInsurance ?? undefined}
          onClose={closeForm}
          onSaved={closeForm}
        />
      )}

      {deleteInsurance && (
        <ConfirmDialog
          title="Delete insurance"
          message={`Delete "${deleteInsurance.name}" (${deleteInsurance.insurer}, ${deleteInsurance.currency} ${deleteInsurance.amount.toFixed(2)})? Its attachments are deleted too. This cannot be undone.`}
          confirmLabel="Delete"
          pending={deleteMut.isPending}
          error={deleteMut.isError ? errorMessage(deleteMut.error, 'Could not delete the insurance. Try again.') : null}
          onConfirm={() => deleteMut.mutate(deleteInsurance.id)}
          onCancel={() => setDeleteInsurance(null)}
        />
      )}

      {showBulkEdit && (
        <BulkEditModal
          count={visibleSelectedCount}
          fields={BULK_FIELDS}
          onApply={handleBulkApply}
          onCancel={() => setShowBulkEdit(false)}
        />
      )}
    </div>
  )
}
