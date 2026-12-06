/**
 * "Find Insurances" wizard — scans a bucket's subscriptions with AI to flag
 * ones that look like insurance policies, then lets the user pick which to
 * migrate into insurance records. Migration deletes the source subscription,
 * so it always goes through a confirmation. Rows that fail stay selected with
 * their error, so the user can retry just those.
 */

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import { aiImportApi } from '../../api/aiImport'
import ConfirmDialog from '../../components/ConfirmDialog'
import CurrencyDisplay from '../../components/CurrencyDisplay'
import IntervalBadge from '../../components/IntervalBadge'
import ImportResultCard from '../../components/ImportResultCard'
import QueryError from '../../components/QueryError'
import type { InsuranceCandidate } from '../../types'
import { BucketSelect, ConfidenceBadge } from './importShared'
import { INPUT_CLS, PRESELECT_COPY, isPreselected, useBuckets } from './importHelpers'

interface Row extends InsuranceCandidate {
  selected: boolean
  insurer: string
  category: string
  error?: string
}

interface ResultSummary {
  bucketId: string
  migrated: number
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

export default function FindInsurancesPanel() {
  const qc = useQueryClient()
  const buckets = useBuckets()
  const [bucketId, setBucketId] = useState('')
  const [scanning, setScanning] = useState(false)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [noneFound, setNoneFound] = useState(false)
  const [error, setError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [migrating, setMigrating] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [result, setResult] = useState<ResultSummary | null>(null)
  const [pendingBucket, setPendingBucket] = useState<string | null>(null)

  // Bumped to invalidate an in-flight scan when the bucket changes or the panel unmounts.
  const requestRef = useRef(0)
  const migratingRef = useRef(false)

  useEffect(() => () => {
    requestRef.current += 1
  }, [])

  const selectedRows = rows?.filter((r) => r.selected) ?? []
  const missingInsurer = selectedRows.filter((r) => r.insurer.trim() === '')
  const canMigrate = bucketId !== '' && selectedRows.length > 0 && missingInsurer.length === 0 && !migrating
  const selectedCount = selectedRows.length
  const listedNames = selectedRows
    .slice(0, 3)
    .map((r) => r.name)
    .join(', ')
  const moreCount = selectedCount - 3

  const handleScan = async () => {
    if (!bucketId || scanning) return
    const token = ++requestRef.current
    const target = bucketId
    setScanning(true)
    setError('')
    setResult(null)
    setRows(null)
    setNoneFound(false)
    setConfirmOpen(false)
    try {
      const candidates = await aiImportApi.detectInsuranceCandidates(target)
      if (token !== requestRef.current) return
      setNoneFound(candidates.length === 0)
      setRows(
        candidates.map((c) => ({
          ...c,
          selected: isPreselected(c.confidence),
          insurer: c.suggested_insurer,
          category: c.suggested_category,
        })),
      )
    } catch (e) {
      if (token !== requestRef.current) return
      setError(e instanceof Error ? e.message : 'Scan failed')
    } finally {
      if (token === requestRef.current) setScanning(false)
    }
  }

  const applyBucket = (id: string) => {
    requestRef.current += 1
    setBucketId(id)
    setRows(null)
    setNoneFound(false)
    setResult(null)
    setError('')
    setScanning(false)
    setConfirmOpen(false)
    setConfirmError(null)
  }

  const requestBucket = (id: string) => {
    if (id === bucketId) return
    if (rows && rows.length > 0) setPendingBucket(id)
    else applyBucket(id)
  }

  const updateRow = (id: string, patch: Partial<Row>) => {
    setRows((prev) => prev?.map((r) => (r.subscription_id === id ? { ...r, ...patch } : r)) ?? null)
  }

  const runMigration = async () => {
    if (migratingRef.current || !bucketId || selectedRows.length === 0) return
    const target = bucketId
    const batch = selectedRows
    migratingRef.current = true
    setMigrating(true)
    setConfirmError(null)
    setRows((prev) => prev?.map((r) => ({ ...r, error: undefined })) ?? null)

    const done = new Set<string>()
    const failed = new Map<string, string>()
    for (const row of batch) {
      try {
        await aiImportApi.migrateToInsurance(target, row.subscription_id, {
          insurer: row.insurer.trim(),
          category_name: row.category.trim() || undefined,
        })
        done.add(row.subscription_id)
      } catch (e) {
        failed.set(row.subscription_id, e instanceof Error ? e.message : 'the migration failed')
      }
    }

    setRows((prev) => {
      const next = (prev ?? [])
        .filter((r) => !done.has(r.subscription_id))
        .map((r) => (failed.has(r.subscription_id) ? { ...r, error: failed.get(r.subscription_id) } : r))
      return next.length > 0 ? next : null
    })
    setResult((prev) => ({
      bucketId: target,
      migrated: (prev && prev.bucketId === target ? prev.migrated : 0) + done.size,
    }))
    migratingRef.current = false
    setMigrating(false)
    void qc.invalidateQueries({ queryKey: ['subscriptions', target] })
    void qc.invalidateQueries({ queryKey: ['insurances', target] })

    if (failed.size === 0) {
      setConfirmOpen(false)
    } else {
      setConfirmError(
        `${failed.size} of ${batch.length} could not be migrated. Their subscriptions were not changed. Retry them, or cancel and review the rows.`,
      )
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <p className="text-sm text-gray-600">
        AI scans a bucket&apos;s subscriptions and flags ones that look like insurance policies. Review
        the suggestions, adjust the insurer and category if needed, then choose which ones to migrate.
        Nothing changes until you confirm.
      </p>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        {buckets.isError && <QueryError what="buckets" onRetry={() => void buckets.refetch()} />}

        <BucketSelect
          id="find-bucket"
          label="Bucket to scan"
          value={bucketId}
          onChange={requestBucket}
          buckets={buckets.data ?? []}
          loading={buckets.isLoading}
          disabled={scanning || migrating}
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleScan()}
            disabled={!bucketId || scanning || migrating}
            aria-busy={scanning || undefined}
            className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {scanning ? (
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={15} aria-hidden="true" />
            )}
            {scanning ? 'Scanning…' : 'Scan for insurances'}
          </button>
          {!bucketId && <p className="text-xs text-gray-600">Select a bucket to scan first.</p>}
          {scanning && (
            <p role="status" className="text-xs text-gray-700">
              This can take a few seconds.
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>

      {noneFound && (
        <div className="bg-white rounded-2xl border border-gray-200 py-10 px-6 text-center space-y-2">
          <p className="text-sm text-gray-700">No insurance-like subscriptions found in this bucket.</p>
          <p className="text-sm text-gray-600">
            Try another bucket, or{' '}
            <Link to={`/buckets/${bucketId}/insurances`} className="text-blue-700 underline">
              add insurances manually
            </Link>
            .
          </p>
        </div>
      )}

      {result && result.migrated > 0 && (
        <ImportResultCard
          title="Migration result"
          successCount={result.migrated}
          successLabel="migrated to insurances"
          notes="The original subscriptions were deleted."
          footer={
            <Link to={`/buckets/${result.bucketId}/insurances`} className="text-sm text-blue-700 underline">
              View insurances
            </Link>
          }
          onDismiss={() => setResult(null)}
        />
      )}

      {rows && rows.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200">
          <p className="px-4 pt-4 text-sm text-gray-600">{PRESELECT_COPY}</p>
          <ul className="divide-y divide-gray-100 mt-3">
            {rows.map((row) => {
              const insurerMissing = row.selected && row.insurer.trim() === ''
              return (
                <li key={row.subscription_id} className="flex items-start gap-3 px-4 py-3">
                  <input
                    type="checkbox"
                    className="mt-1.5 h-4 w-4 shrink-0"
                    checked={row.selected}
                    disabled={migrating}
                    aria-label={`Migrate ${row.name}`}
                    onChange={(e) => updateRow(row.subscription_id, { selected: e.target.checked })}
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-800 truncate">{row.name}</p>
                        <p className="text-xs text-gray-600">{row.provider_name ?? 'no provider'}</p>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <CurrencyDisplay
                          amount={row.amount}
                          currency={row.currency}
                          className="font-semibold text-gray-800 text-sm"
                        />
                        <div className="mt-0.5">
                          <IntervalBadge interval={row.recurring_interval} />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <ConfidenceBadge confidence={row.confidence} />
                    </div>
                    {row.reason && (
                      <p className="text-xs text-gray-700">
                        <span className="font-medium">Why flagged:</span> {row.reason}
                      </p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label htmlFor={`${row.subscription_id}-insurer`} className="block text-xs font-medium text-gray-700 mb-1">
                          Insurer
                        </label>
                        <input
                          id={`${row.subscription_id}-insurer`}
                          value={row.insurer}
                          disabled={migrating}
                          aria-invalid={insurerMissing || undefined}
                          aria-describedby={insurerMissing ? `${row.subscription_id}-insurer-error` : undefined}
                          onChange={(e) => updateRow(row.subscription_id, { insurer: e.target.value })}
                          className={INPUT_CLS}
                        />
                        {insurerMissing && (
                          <p id={`${row.subscription_id}-insurer-error`} className="text-xs text-red-700 mt-1">
                            Enter the insurer to migrate this row.
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor={`${row.subscription_id}-category`} className="block text-xs font-medium text-gray-700 mb-1">
                          Category
                        </label>
                        <input
                          id={`${row.subscription_id}-category`}
                          value={row.category}
                          disabled={migrating}
                          onChange={(e) => updateRow(row.subscription_id, { category: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>

                    {row.error && (
                      <p role="alert" className="text-xs text-red-800">
                        Not migrated: {row.error}. The subscription was not changed, and it is still selected.
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="px-4 py-3 flex flex-wrap items-center justify-end gap-3 border-t border-gray-100">
            {missingInsurer.length > 0 && (
              <p className="text-xs text-red-700 mr-auto">
                Enter an insurer for {missingInsurer.length} selected {plural(missingInsurer.length, 'row', 'rows')}.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setConfirmError(null)
                setConfirmOpen(true)
              }}
              disabled={!canMigrate}
              className="flex items-center gap-2 bg-red-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition"
            >
              <ShieldCheck size={15} aria-hidden="true" />
              {migrating
                ? 'Migrating…'
                : selectedCount > 0
                  ? `Migrate and delete ${selectedCount}`
                  : 'Migrate selected'}
            </button>
          </div>
        </div>
      )}

      {confirmOpen && selectedCount > 0 && (
        <ConfirmDialog
          title={`Migrate and delete ${selectedCount} ${plural(selectedCount, 'subscription', 'subscriptions')}?`}
          message={`${listedNames}${moreCount > 0 ? ` and ${moreCount} more` : ''} will be converted into insurance records. The original ${plural(selectedCount, 'subscription is', 'subscriptions are')} permanently deleted along with ${plural(selectedCount, 'its', 'their')} change history. Owner and attached documents move to the new insurance. This cannot be undone.`}
          confirmLabel={confirmError ? `Retry ${selectedCount}` : `Migrate and delete ${selectedCount}`}
          onConfirm={() => void runMigration()}
          onCancel={() => {
            if (migrating) return
            setConfirmOpen(false)
            setConfirmError(null)
          }}
          pending={migrating}
          error={confirmError}
        />
      )}

      {pendingBucket && (
        <ConfirmDialog
          title="Discard these suggestions?"
          message={`The ${rows?.length ?? 0} suggestions on screen and your edits to them will be discarded.`}
          confirmLabel="Discard and switch"
          onConfirm={() => {
            applyBucket(pendingBucket)
            setPendingBucket(null)
          }}
          onCancel={() => setPendingBucket(null)}
        />
      )}
    </div>
  )
}
