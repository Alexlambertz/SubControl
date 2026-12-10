/**
 * "From a document" panel: upload a policy PDF or a photo/screenshot, let the
 * AI propose subscription/insurance records extracted from it, then let the
 * user review and edit them and select which ones to create. Nothing is
 * created until the user explicitly confirms. When a proposed insurance is
 * created, the original file is attached to it as the policy document.
 * Fields the AI did not find stay empty ("Not detected") and block creation.
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Plus } from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import { insurancesApi } from '../../api/insurances'
import { aiImportApi } from '../../api/aiImport'
import Button from '../../components/Button'
import Card from '../../components/Card'
import ConfirmDialog from '../../components/ConfirmDialog'
import DateField from '../../components/DateField'
import Field from '../../components/Field'
import FileDropZone from '../../components/FileDropZone'
import Icon from '../../components/Icon'
import ImportResultCard from '../../components/ImportResultCard'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import { INTERVAL_LABELS } from '../../types'
import type { AiConfidence, ExtractedRecord, ExtractedRecordFields, RecurringInterval } from '../../types'
import { ConfidenceBadge, ImportBucketField, SuggestedBadge } from './importShared'
import { PRESELECT_COPY, isPreselected, useImportBucket } from './importHelpers'
import { useElapsedSeconds } from './useElapsedSeconds'

const MAX_BYTES = 20 * 1024 * 1024
const ACCEPT = '.pdf,.png,.jpg,.jpeg'

interface Row {
  clientId: string
  type: ExtractedRecord['type']
  confidence: AiConfidence
  selected: boolean
  fields: ExtractedRecordFields
  /** Set once the record exists, so a retry never creates it twice. */
  createdId?: string
  /** Creating the record failed; the row keeps its edits for another try. */
  error?: string
  /** The record exists but the source document did not attach. */
  attachError?: string
}

type Pending = { kind: 'bucket'; bucketId: string } | { kind: 'file'; file: File } | { kind: 'discard' }

interface ResultSummary {
  bucketId: string
  created: number
  subscriptions: number
  insurances: number
}

interface ReadyRecord {
  name: string
  party: string
  interval: RecurringInterval
  amount: number
  currency: string
}

function isInterval(value: string | undefined): value is RecurringInterval {
  return value !== undefined && value in INTERVAL_LABELS
}

/** Returns the fields that must be set before a row can be created. */
function checkRow(row: Row): { missing: string[]; ready: ReadyRecord | null } {
  const f = row.fields
  const name = f.name?.trim() ?? ''
  const party = (row.type === 'insurance' ? f.insurer : f.provider_name)?.trim() ?? ''
  const interval = f.recurring_interval
  const amount = f.amount
  const currency = f.currency?.trim() ?? ''

  const missing: string[] = []
  if (!name) missing.push('name')
  if (!party) missing.push('company')
  if (!isInterval(interval)) missing.push('how often')
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) missing.push('amount')
  if (!/^[A-Z]{3}$/.test(currency)) missing.push('currency')

  if (missing.length > 0 || !isInterval(interval) || typeof amount !== 'number') {
    return { missing, ready: null }
  }
  return { missing, ready: { name, party, interval, amount, currency } }
}

function toRow(record: ExtractedRecord, clientId: string): Row {
  return {
    clientId,
    type: record.type,
    confidence: record.confidence,
    selected: isPreselected(record.confidence),
    fields: { ...record.fields },
  }
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback
}

export default function AiDocumentImportPanel() {
  const qc = useQueryClient()
  const bucket = useImportBucket()
  const bucketId = bucket.bucketId
  // The bucket the current suggestions were extracted for. Records are always created there.
  const [rowsBucketId, setRowsBucketId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [startedAt, setStartedAt] = useState(0)
  const elapsed = useElapsedSeconds(extracting, startedAt)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [noneFound, setNoneFound] = useState(false)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [attachingId, setAttachingId] = useState<string | null>(null)
  const [result, setResult] = useState<ResultSummary | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)

  // Bumped to invalidate in-flight extractions (bucket change, cancel, unmount).
  const requestRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const seqRef = useRef(0)
  const creatingRef = useRef(false)

  // Invalidates the in-flight extraction and aborts its HTTP request.
  const invalidate = () => {
    requestRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
  }

  useEffect(() => () => {
    requestRef.current += 1
    abortRef.current?.abort()
  }, [])

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => {
    if (!previewUrl) return
    return () => URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const isPdf = file ? file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') : false
  const hasOpenRows = (rows?.length ?? 0) > 0
  const stale = hasOpenRows && rowsBucketId !== bucketId
  const rowsBucketName = bucket.buckets.find((b) => b.id === rowsBucketId)?.name ?? 'the earlier bucket'

  const startExtraction = async (target: string, source: File) => {
    if (source.size > MAX_BYTES) {
      setError(`${source.name} is larger than 20 MB.`)
      return
    }
    invalidate()
    const token = requestRef.current
    const controller = new AbortController()
    abortRef.current = controller
    setFile(source)
    setError('')
    setResult(null)
    setRows(null)
    setNoneFound(false)
    setRowsBucketId(target)
    setExtracting(true)
    setStartedAt(Date.now())
    try {
      const records = await aiImportApi.extractFromDocument(target, source, controller.signal)
      if (token !== requestRef.current) return
      setNoneFound(records.length === 0)
      setRows(records.map((r) => toRow(r, `row-${++seqRef.current}`)))
    } catch (e) {
      if (token !== requestRef.current) return
      setError(errorMessage(e, 'Couldn’t read the document. Try again.'))
    } finally {
      if (token === requestRef.current) setExtracting(false)
    }
  }

  const cancelExtraction = () => {
    invalidate()
    setExtracting(false)
    setFile(null)
    setRowsBucketId('')
    setError('')
  }

  const clearSuggestions = () => {
    invalidate()
    setRows(null)
    setRowsBucketId('')
    setNoneFound(false)
    setResult(null)
    setFile(null)
    setError('')
    setExtracting(false)
    setPending(null)
  }

  const applyBucket = (id: string) => {
    clearSuggestions()
    bucket.pick(id)
  }

  const requestBucket = (id: string) => {
    if (id === bucketId) return
    if (hasOpenRows) setPending({ kind: 'bucket', bucketId: id })
    else applyBucket(id)
  }

  const requestFile = (source: File) => {
    if (!bucketId || extracting || creating) return
    if (hasOpenRows) setPending({ kind: 'file', file: source })
    else void startExtraction(bucketId, source)
  }

  const confirmPending = () => {
    const next = pending
    setPending(null)
    if (!next) return
    if (next.kind === 'bucket') applyBucket(next.bucketId)
    else if (next.kind === 'discard') clearSuggestions()
    else void startExtraction(bucketId, next.file)
  }

  const updateRow = (id: string, patch: Partial<Row>) => {
    setRows((prev) => prev?.map((r) => (r.clientId === id ? { ...r, ...patch } : r)) ?? null)
  }
  const updateFields = (id: string, patch: Partial<ExtractedRecordFields>) => {
    setRows(
      (prev) =>
        prev?.map((r) => (r.clientId === id ? { ...r, fields: { ...r.fields, ...patch } } : r)) ?? null,
    )
  }

  const createable = rows?.filter((r) => r.selected && !r.createdId) ?? []
  const blocked = createable
    .map((row) => ({ row, missing: checkRow(row).missing }))
    .filter((entry) => entry.missing.length > 0)
  const attention = rows?.filter((r) => r.error || r.attachError) ?? []
  const canCreate =
    Boolean(rowsBucketId) &&
    !stale &&
    file !== null &&
    createable.length > 0 &&
    blocked.length === 0 &&
    !extracting &&
    !creating

  const handleCreate = async () => {
    if (creatingRef.current || !canCreate || !file) return
    const target = rowsBucketId
    const source = file
    const batch = createable
    creatingRef.current = true
    setCreating(true)
    setResult(null)

    const patchRows = (ids: string[], patch: Partial<Row>) => {
      setRows((prev) => prev?.map((r) => (ids.includes(r.clientId) ? { ...r, ...patch } : r)) ?? null)
    }
    patchRows(
      batch.map((r) => r.clientId),
      { error: undefined, attachError: undefined },
    )

    const doneIds: string[] = []
    for (const row of batch) {
      const ready = checkRow(row).ready
      if (!ready) continue
      const f = row.fields
      try {
        if (row.type === 'subscription') {
          await subscriptionsApi.create(target, {
            name: ready.name,
            provider_name: ready.party,
            recurring_interval: ready.interval,
            recurring_date: f.recurring_date || undefined,
            end_date: f.end_date || undefined,
            amount: ready.amount,
            currency: ready.currency,
            category_name: f.category_name || undefined,
          })
          doneIds.push(row.clientId)
          continue
        }
        const insurance = await insurancesApi.create(target, {
          name: ready.name,
          insurer: ready.party,
          policy_number: f.policy_number || undefined,
          recurring_interval: ready.interval,
          recurring_date: f.recurring_date || undefined,
          end_date: f.end_date || undefined,
          amount: ready.amount,
          currency: ready.currency,
          category_name: f.category_name || undefined,
          notes: f.notes || undefined,
        })
        patchRows([row.clientId], { createdId: insurance.id })
        try {
          await insurancesApi.uploadAttachment(target, insurance.id, source)
          doneIds.push(row.clientId)
        } catch (e) {
          patchRows([row.clientId], { attachError: errorMessage(e, 'upload failed') })
        }
      } catch (e) {
        patchRows([row.clientId], { error: errorMessage(e, 'Could not add this contract') })
      }
    }

    const done = batch.filter((r) => doneIds.includes(r.clientId))
    setRows((prev) => prev?.filter((r) => !doneIds.includes(r.clientId)) ?? null)
    setResult({
      bucketId: target,
      created: done.length,
      subscriptions: done.filter((r) => r.type === 'subscription').length,
      insurances: done.filter((r) => r.type === 'insurance').length,
    })
    creatingRef.current = false
    setCreating(false)
    void qc.invalidateQueries({ queryKey: ['subscriptions', target] })
    void qc.invalidateQueries({ queryKey: ['insurances', target] })
  }

  // Retries only the attachment of a record that already exists: never creates it again.
  const retryAttach = async (row: Row) => {
    if (!row.createdId || !file || !rowsBucketId || attachingId) return
    const target = rowsBucketId
    const insuranceId = row.createdId
    setAttachingId(row.clientId)
    updateRow(row.clientId, { attachError: undefined })
    try {
      await insurancesApi.uploadAttachment(target, insuranceId, file)
      setRows((prev) => prev?.filter((r) => r.clientId !== row.clientId) ?? null)
      setResult((prev) => ({
        bucketId: target,
        created: (prev?.created ?? 0) + 1,
        subscriptions: prev?.subscriptions ?? 0,
        insurances: (prev?.insurances ?? 0) + 1,
      }))
      void qc.invalidateQueries({ queryKey: ['insurances', target] })
    } catch (e) {
      updateRow(row.clientId, { attachError: errorMessage(e, 'upload failed') })
    } finally {
      setAttachingId(null)
    }
  }

  const sourceName = file?.name ?? ''
  const hintId = 'ai-create-hint'

  return (
    <div className="max-w-5xl space-y-5">
      <p className="text-body text-ink-soft">
        Upload a policy, an invoice, or a screenshot of a confirmation email. AI suggests the contracts it finds.
        Review and edit everything, then choose which ones to add.
      </p>

      <Card className="space-y-4">
        {bucket.isError && <QueryError what="buckets" onRetry={bucket.refetch} />}

        <ImportBucketField
          id="ai-bucket"
          bucket={bucket}
          onPick={requestBucket}
          disabled={extracting || creating}
        />

        <FileDropZone
          onFiles={(files) => {
            const [source] = files
            if (source) requestFile(source)
          }}
          accept={ACCEPT}
          disabled={!bucketId || extracting || creating}
          label={!bucketId ? 'Choose a bucket first' : 'Drop a document here, or browse'}
          hint="PDF (text or scanned), PNG, or JPG · max 20 MB"
          ariaLabel="Choose a document to import"
        />

        {extracting && (
          <Notice
            variant="info"
            action={
              <Button variant="secondary" size="sm" onClick={cancelExtraction}>
                Cancel
              </Button>
            }
          >
            <span className="flex items-center gap-2">
              Reading {sourceName}… {elapsed}s
            </span>
          </Notice>
        )}
        {error && <Notice variant="danger">{error}</Notice>}
      </Card>

      {noneFound && (
        <Card className="space-y-2 py-10 text-center">
          <p className="text-body font-bold text-ink">No contracts could be read from this document.</p>
          <p className="text-body text-ink-soft">Try a clearer scan, or add the contract by hand.</p>
        </Card>
      )}

      {result && (
        <ImportResultCard
          title="Import result"
          successCount={result.created}
          successLabel="added"
          failures={attention.map((r) => ({
            label: r.fields.name?.trim() || 'Unnamed contract',
            message: r.error ?? `Added, but the document did not attach: ${r.attachError ?? ''}`,
          }))}
          notes={
            attention.length > 0 ? 'Contracts that need attention are listed below and keep your edits.' : undefined
          }
          footer={
            <div className="flex flex-wrap gap-4 text-body">
              {result.subscriptions > 0 && (
                <Link
                  to={`/contracts?bucket=${result.bucketId}&kind=subscription`}
                  className="font-bold text-action-text underline"
                >
                  View subscriptions
                </Link>
              )}
              {result.insurances > 0 && (
                <Link
                  to={`/contracts?bucket=${result.bucketId}&kind=insurance`}
                  className="font-bold text-action-text underline"
                >
                  View insurances
                </Link>
              )}
            </div>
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
          The bucket changed. These suggestions are for {rowsBucketName}. Discard them to start again in the new
          bucket.
        </Notice>
      )}

      {rows && rows.length > 0 && (
        <div className={file && previewUrl ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:items-start xl:gap-6' : ''}>
          <div className="min-w-0 space-y-4">
            <p className="text-body text-ink-soft">
              <span className="font-bold text-ink">These are suggestions.</span> Check them against the source
              document. {PRESELECT_COPY}
            </p>

            <Card className="p-0 sm:p-0">
              <ul className="divide-y divide-hairline">
                {rows.map((row, index) => {
                  const { missing } = checkRow(row)
                  const locked = Boolean(row.createdId)
                  const label = row.fields.name?.trim() || 'Unnamed contract'
                  const base = row.clientId
                  const partyValue = row.fields.provider_name ?? row.fields.insurer ?? ''
                  return (
                    <li key={row.clientId} className="space-y-4 px-4 py-5 sm:px-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex min-h-11 items-center gap-2 text-body font-bold text-ink">
                            <input
                              type="checkbox"
                              className="size-5 accent-action"
                              checked={row.selected}
                              disabled={locked}
                              aria-label={`Include contract ${index + 1}: ${label}`}
                              onChange={(e) => updateRow(row.clientId, { selected: e.target.checked })}
                            />
                            Include
                          </label>
                          <Field
                            as="select"
                            id={`${base}-type`}
                            label="Kind"
                            value={row.type}
                            disabled={locked}
                            onChange={(e) => updateRow(row.clientId, { type: e.target.value as Row['type'] })}
                          >
                            <option value="subscription">Subscription</option>
                            <option value="insurance">Insurance</option>
                          </Field>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <SuggestedBadge />
                          <ConfidenceBadge confidence={row.confidence} />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field
                          id={`${base}-name`}
                          label="Name"
                          value={row.fields.name ?? ''}
                          disabled={locked}
                          placeholder="Not detected"
                          onChange={(e) => updateFields(row.clientId, { name: e.target.value })}
                        />
                        <Field
                          id={`${base}-party`}
                          label="Company"
                          value={partyValue}
                          disabled={locked}
                          placeholder="Not detected"
                          onChange={(e) =>
                            updateFields(row.clientId, { provider_name: e.target.value, insurer: e.target.value })
                          }
                        />

                        {row.type === 'insurance' && (
                          <Field
                            id={`${base}-policy`}
                            label="Policy number"
                            value={row.fields.policy_number ?? ''}
                            disabled={locked}
                            placeholder="Optional"
                            onChange={(e) => updateFields(row.clientId, { policy_number: e.target.value })}
                          />
                        )}

                        <Field
                          as="select"
                          id={`${base}-interval`}
                          label="How often"
                          value={row.fields.recurring_interval ?? ''}
                          disabled={locked}
                          onChange={(e) => updateFields(row.clientId, { recurring_interval: e.target.value })}
                        >
                          <option value="">Not detected</option>
                          {(Object.entries(INTERVAL_LABELS) as [RecurringInterval, string][]).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </Field>

                        <div className="grid grid-cols-2 gap-4">
                          <Field
                            id={`${base}-amount`}
                            label="Amount"
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            value={row.fields.amount ?? ''}
                            disabled={locked}
                            placeholder="Not detected"
                            onChange={(e) =>
                              updateFields(row.clientId, {
                                amount: e.target.value === '' ? undefined : Number(e.target.value),
                              })
                            }
                          />
                          <Field
                            id={`${base}-currency`}
                            label="Currency"
                            value={row.fields.currency ?? ''}
                            disabled={locked}
                            maxLength={3}
                            autoCapitalize="characters"
                            placeholder="Not detected"
                            onChange={(e) => updateFields(row.clientId, { currency: e.target.value.toUpperCase() })}
                          />
                        </div>

                        <Field
                          id={`${base}-category`}
                          label="Category"
                          value={row.fields.category_name ?? ''}
                          disabled={locked}
                          placeholder="Optional"
                          onChange={(e) => updateFields(row.clientId, { category_name: e.target.value })}
                        />

                        <DateField
                          label="Last payment"
                          value={row.fields.recurring_date ?? ''}
                          onChange={(v) => updateFields(row.clientId, { recurring_date: v })}
                        />
                      </div>

                      {!locked && missing.length > 0 && (
                        <p className="rounded-field bg-warning-soft px-4 py-3 text-caption font-bold text-warning">
                          Not detected: {missing.join(', ')}. Enter {missing.length === 1 ? 'it' : 'them'} to add
                          this contract.
                        </p>
                      )}
                      {!locked && missing.length === 0 && row.confidence === 'low' && (
                        <p className="text-caption text-ink-soft">Low confidence: check every field against the document.</p>
                      )}
                      {row.error && (
                        <Notice variant="danger">
                          Not added: {row.error}. Your edits are kept, so you can try again.
                        </Notice>
                      )}
                      {row.attachError && (
                        <Notice
                          variant="danger"
                          action={
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void retryAttach(row)}
                              disabled={attachingId !== null}
                              loading={attachingId === row.clientId}
                            >
                              {attachingId === row.clientId ? 'Attaching…' : 'Retry attaching document'}
                            </Button>
                          }
                        >
                          Added, but the document did not attach: {row.attachError}
                        </Notice>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Card>

            {rows.length > 0 && (
              <div className="flex flex-col items-end gap-2">
                {blocked.length > 0 && (
                  <p id={hintId} className="text-right text-body text-warning">
                    Fill in the missing details before adding:{' '}
                    {blocked
                      .map(({ row, missing }) => `${row.fields.name?.trim() || 'Unnamed contract'} (${missing.join(', ')})`)
                      .join('; ')}
                    .
                  </p>
                )}
                <Button
                  onClick={() => void handleCreate()}
                  disabled={!canCreate}
                  loading={creating}
                  aria-describedby={blocked.length > 0 ? hintId : undefined}
                >
                  {!creating && <Icon icon={Plus} />}
                  {creating
                    ? 'Adding…'
                    : attention.length > 0
                      ? `Retry ${createable.length}`
                      : `Add ${createable.length} ${createable.length === 1 ? 'contract' : 'contracts'}`}
                </Button>
              </div>
            )}
          </div>

          {file && previewUrl && (
            <aside aria-label="Source document" className="mt-6 min-w-0 space-y-3 xl:sticky xl:top-4 xl:mt-0">
              <Card className="space-y-3 p-3 sm:p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-2 text-caption font-bold text-ink">
                    <Icon icon={FileText} size={20} className="shrink-0 text-ink-soft" />
                    <span className="truncate" title={file.name}>
                      {file.name}
                    </span>
                  </p>
                  <a href={previewUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center text-caption font-bold text-action-text underline">
                    Open original
                  </a>
                </div>
                {isPdf ? (
                  <iframe title={`Preview of ${file.name}`} src={previewUrl} className="h-[60vh] w-full rounded-field border border-hairline" />
                ) : (
                  <img
                    src={previewUrl}
                    alt={`Preview of ${file.name}`}
                    className="max-h-[60vh] w-full rounded-field border border-hairline bg-ground-deep object-contain"
                  />
                )}
              </Card>
            </aside>
          )}
        </div>
      )}

      {pending && (
        <ConfirmDialog
          title="Discard the suggestions?"
          message={`The ${rows?.length ?? 0} suggestion${(rows?.length ?? 0) === 1 ? '' : 's'} on screen and your edits to them will be discarded.`}
          confirmLabel="Discard and continue"
          danger
          onConfirm={confirmPending}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  )
}
