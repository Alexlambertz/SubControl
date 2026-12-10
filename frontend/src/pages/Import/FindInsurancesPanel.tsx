/**
 * "Find insurances" panel: scans a bucket's subscriptions with AI to flag the
 * ones that look like insurance policies, then lets the user move the chosen
 * ones to Insurance. Moving deletes the source subscription, so it always goes
 * through a confirmation. Rows that fail stay selected with their error, so the
 * user can retry just those.
 */

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ShieldCheck, Sparkles } from 'lucide-react'
import { aiImportApi } from '../../api/aiImport'
import Button from '../../components/Button'
import Card from '../../components/Card'
import ConfirmDialog from '../../components/ConfirmDialog'
import Field from '../../components/Field'
import ImportResultCard from '../../components/ImportResultCard'
import Icon from '../../components/Icon'
import Money from '../../components/Money'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import { INTERVAL_LABELS, type InsuranceCandidate } from '../../types'
import { ConfidenceBadge, ImportBucketField, SuggestedBadge } from './importShared'
import { PRESELECT_COPY, isPreselected, useImportBucket } from './importHelpers'
import { useElapsedSeconds } from './useElapsedSeconds'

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

type Pending = { kind: 'bucket'; bucketId: string } | { kind: 'discard' }

export default function FindInsurancesPanel() {
  const qc = useQueryClient()
  const bucket = useImportBucket()
  const bucketId = bucket.bucketId
  const [rowsBucketId, setRowsBucketId] = useState('')
  const [scanning, setScanning] = useState(false)
  const [scanStartedAt, setScanStartedAt] = useState(0)
  const scanElapsed = useElapsedSeconds(scanning, scanStartedAt)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [noneFound, setNoneFound] = useState(false)
  const [error, setError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [migrating, setMigrating] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [result, setResult] = useState<ResultSummary | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)

  // Bumped to invalidate an in-flight scan when the bucket changes or the panel unmounts.
  const requestRef = useRef(0)
  const migratingRef = useRef(false)

  useEffect(() => () => {
    requestRef.current += 1
  }, [])

  const selectedRows = rows?.filter((r) => r.selected) ?? []
  const missingInsurer = selectedRows.filter((r) => r.insurer.trim() === '')
  const stale = rows !== null && rows.length > 0 && rowsBucketId !== bucketId
  const canMigrate =
    bucketId !== '' && !stale && selectedRows.length > 0 && missingInsurer.length === 0 && !migrating
  const selectedCount = selectedRows.length
  const listedNames = selectedRows.slice(0, 3).map((r) => r.name).join(', ')
  const moreCount = selectedCount - 3
  const rowsBucketName = bucket.buckets.find((b) => b.id === rowsBucketId)?.name ?? 'the previous bucket'

  const handleScan = async () => {
    if (!bucketId || scanning) return
    const token = ++requestRef.current
    const target = bucketId
    setScanning(true)
    setScanStartedAt(Date.now())
    setError('')
    setResult(null)
    setRows(null)
    setNoneFound(false)
    setConfirmOpen(false)
    try {
      const candidates = await aiImportApi.detectInsuranceCandidates(target)
      if (token !== requestRef.current) return
      setRowsBucketId(target)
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
      setError(e instanceof Error ? e.message : 'Couldn’t scan this bucket. Try again.')
    } finally {
      if (token === requestRef.current) setScanning(false)
    }
  }

  const clearSuggestions = () => {
    requestRef.current += 1
    setRows(null)
    setRowsBucketId('')
    setNoneFound(false)
    setResult(null)
    setError('')
    setScanning(false)
    setConfirmOpen(false)
    setConfirmError(null)
  }

  const applyBucket = (id: string) => {
    clearSuggestions()
    bucket.pick(id)
  }

  const requestBucket = (id: string) => {
    if (id === bucketId) return
    if (rows && rows.length > 0) setPending({ kind: 'bucket', bucketId: id })
    else applyBucket(id)
  }

  const updateRow = (id: string, patch: Partial<Row>) => {
    setRows((prev) => prev?.map((r) => (r.subscription_id === id ? { ...r, ...patch } : r)) ?? null)
  }

  const runMigration = async () => {
    if (migratingRef.current || !rowsBucketId || selectedRows.length === 0) return
    const target = rowsBucketId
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
        failed.set(row.subscription_id, e instanceof Error ? e.message : 'the move failed')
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
        `${failed.size} of ${batch.length} could not be moved. Their subscriptions were not changed. Retry them, or cancel and review the rows.`,
      )
    }
  }

  return (
    <div className="max-w-2xl space-y-5">
      <p className="text-body text-ink-soft">
        AI looks through a bucket’s subscriptions for ones that are really insurance policies. Check the
        suggested company and category, then choose which ones to move to Insurance. Nothing changes until you
        confirm.
      </p>

      <Card className="space-y-4">
        {bucket.isError && <QueryError what="buckets" onRetry={bucket.refetch} />}

        <ImportBucketField
          id="find-bucket"
          bucket={bucket}
          onPick={requestBucket}
          disabled={scanning || migrating}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => void handleScan()} disabled={!bucketId || scanning || migrating} loading={scanning}>
            {!scanning && <Icon icon={Sparkles} />}
            {scanning ? 'Scanning…' : 'Scan for insurances'}
          </Button>
          {!bucketId && <p className="text-caption text-ink-soft">Choose a bucket to scan first.</p>}
        </div>
        {scanning && (
          <p role="status" className="text-body text-ink-soft">
            Scanning… {scanElapsed}s. This can take a few seconds.
          </p>
        )}

        {error && <Notice variant="danger">{error}</Notice>}
      </Card>

      {noneFound && (
        <Card className="space-y-2 py-8 text-center">
          <p className="text-body font-bold text-ink">No insurance-like subscriptions found in this bucket.</p>
          <p className="text-body text-ink-soft">
            Try another bucket, or{' '}
            <Link to={`/contracts?bucket=${rowsBucketId || bucketId}&kind=insurance`} className="font-bold text-action-text underline">
              add insurances by hand
            </Link>
            .
          </p>
        </Card>
      )}

      {result && result.migrated > 0 && (
        <ImportResultCard
          title="Move result"
          successCount={result.migrated}
          successLabel="moved to insurance"
          notes="The original subscriptions were deleted."
          footer={
            <Link
              to={`/contracts?bucket=${result.bucketId}&kind=insurance`}
              className="text-body font-bold text-action-text underline"
            >
              View insurances
            </Link>
          }
          onDismiss={() => setResult(null)}
        />
      )}

      {stale && (
        <Notice
          variant="warning"
          action={
            <Button variant="secondary" size="sm" onClick={() => setPending({ kind: 'discard' })}>
              Discard suggestions
            </Button>
          }
        >
          The bucket changed. These suggestions are for {rowsBucketName}. Discard them to scan the new bucket.
        </Notice>
      )}

      {rows && rows.length > 0 && (
        <Card className="space-y-4 p-0 sm:p-0">
          <p className="px-4 pt-4 text-body text-ink-soft sm:px-5">{PRESELECT_COPY}</p>
          <ul className="divide-y divide-hairline">
            {rows.map((row) => {
              const insurerMissing = row.selected && row.insurer.trim() === ''
              return (
                <li key={row.subscription_id} className="flex items-start gap-3 px-4 py-4 sm:px-5">
                  <label className="-mx-3 -mt-2.5 flex size-11 shrink-0 items-center justify-center">
                    <input
                      type="checkbox"
                      className="size-5 accent-action"
                      checked={row.selected}
                      disabled={migrating}
                      aria-label={`Move ${row.name} to insurance`}
                      onChange={(e) => updateRow(row.subscription_id, { selected: e.target.checked })}
                    />
                  </label>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-body font-bold text-ink">{row.name}</p>
                        <p className="text-caption text-ink-soft">
                          {row.provider_name ?? 'No company'} · {INTERVAL_LABELS[row.recurring_interval]}
                        </p>
                      </div>
                      <Money amount={row.amount} currency={row.currency} size="body" className="shrink-0 text-ink" />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <SuggestedBadge />
                      <ConfidenceBadge confidence={row.confidence} />
                    </div>
                    {row.reason && (
                      <p className="text-caption text-ink-soft">
                        <span className="font-bold text-ink">Why it was flagged:</span> {row.reason}
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field
                        id={`${row.subscription_id}-insurer`}
                        label="Company"
                        value={row.insurer}
                        disabled={migrating}
                        placeholder="Not detected"
                        onChange={(e) => updateRow(row.subscription_id, { insurer: e.target.value })}
                        error={insurerMissing ? 'Enter the company to move this row.' : undefined}
                      />
                      <Field
                        id={`${row.subscription_id}-category`}
                        label="Category"
                        value={row.category}
                        disabled={migrating}
                        placeholder="Optional"
                        onChange={(e) => updateRow(row.subscription_id, { category: e.target.value })}
                      />
                    </div>

                    {row.error && (
                      <Notice variant="danger">
                        Not moved: {row.error}. The subscription was not changed, and it is still selected.
                      </Notice>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-hairline px-4 py-3 sm:px-5">
            {missingInsurer.length > 0 && (
              <p className="mr-auto text-caption font-bold text-danger">
                Enter a company for {missingInsurer.length} selected {plural(missingInsurer.length, 'row', 'rows')}.
              </p>
            )}
            <Button
              variant="danger"
              onClick={() => {
                setConfirmError(null)
                setConfirmOpen(true)
              }}
              disabled={!canMigrate}
            >
              <Icon icon={ShieldCheck} />
              {migrating
                ? 'Moving…'
                : selectedCount > 0
                  ? `Move ${selectedCount} to Insurance`
                  : 'Move to Insurance'}
            </Button>
          </div>
        </Card>
      )}

      {confirmOpen && selectedCount > 0 && (
        <ConfirmDialog
          title={`Move ${selectedCount} ${plural(selectedCount, 'subscription', 'subscriptions')} to Insurance?`}
          message={`${listedNames}${moreCount > 0 ? ` and ${moreCount} more` : ''} will become insurance ${plural(selectedCount, 'contract', 'contracts')}. The original ${plural(selectedCount, 'subscription is', 'subscriptions are')} deleted for good, along with ${plural(selectedCount, 'its', 'their')} change history. The owner and attached documents move to the new insurance. This cannot be undone.`}
          confirmLabel={confirmError ? `Retry ${selectedCount}` : `Move ${selectedCount} to Insurance`}
          danger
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

      {pending && (
        <ConfirmDialog
          title="Discard these suggestions?"
          message={`The ${rows?.length ?? 0} suggestions on screen and your edits to them will be discarded.`}
          confirmLabel="Discard suggestions"
          danger
          onConfirm={() => {
            if (pending.kind === 'bucket') applyBucket(pending.bucketId)
            else clearSuggestions()
            setPending(null)
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  )
}
