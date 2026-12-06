/**
 * "AI Document Import" wizard — upload a policy PDF or a photo/screenshot,
 * let the AI propose subscription/insurance records extracted from it, then
 * let the user review/edit and selectively create them. Nothing is created
 * until the user explicitly clicks "Create selected". When a proposed
 * insurance is confirmed, the original uploaded file is attached to it as the
 * policy document. Fields the AI did not find stay empty and block creation.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Loader2, Plus } from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import { insurancesApi } from '../../api/insurances'
import { aiImportApi } from '../../api/aiImport'
import ConfirmDialog from '../../components/ConfirmDialog'
import DateField from '../../components/DateField'
import FileDropZone from '../../components/FileDropZone'
import ImportResultCard from '../../components/ImportResultCard'
import QueryError from '../../components/QueryError'
import { INTERVAL_LABELS } from '../../types'
import type { AiConfidence, ExtractedRecord, ExtractedRecordFields, RecurringInterval } from '../../types'
import { BucketSelect, ConfidenceBadge } from './importShared'
import { INPUT_CLS, PRESELECT_COPY, isPreselected, useBuckets } from './importHelpers'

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

type Pending = { kind: 'bucket'; bucketId: string } | { kind: 'file'; file: File }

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
  if (!party) missing.push(row.type === 'insurance' ? 'insurer' : 'provider')
  if (!isInterval(interval)) missing.push('billing interval')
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

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-gray-700 mb-1">
        {label}
      </label>
      {children}
    </div>
  )
}

export default function AiDocumentImportPanel() {
  const qc = useQueryClient()
  const buckets = useBuckets()
  const [bucketId, setBucketId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [extracting, setExtracting] = useState(false)
  const [startedAt, setStartedAt] = useState(0)
  const [now, setNow] = useState(0)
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

  useEffect(() => {
    if (!extracting) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [extracting])

  const elapsed = extracting ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0
  const isPdf = file ? file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf') : false
  const hasOpenRows = (rows?.length ?? 0) > 0

  const startExtraction = async (target: string, source: File) => {
    if (source.size > MAX_BYTES) {
      setError(`${source.name} is larger than 20 MB.`)
      return
    }
    invalidate()
    const token = requestRef.current
    const controller = new AbortController()
    abortRef.current = controller
    const started = Date.now()
    setFile(source)
    setError('')
    setResult(null)
    setRows(null)
    setNoneFound(false)
    setExtracting(true)
    setStartedAt(started)
    setNow(started)
    try {
      const records = await aiImportApi.extractFromDocument(target, source, controller.signal)
      if (token !== requestRef.current) return
      setNoneFound(records.length === 0)
      setRows(records.map((r) => toRow(r, `row-${++seqRef.current}`)))
    } catch (e) {
      if (token !== requestRef.current) return
      setError(errorMessage(e, 'Extraction failed'))
    } finally {
      if (token === requestRef.current) setExtracting(false)
    }
  }

  const cancelExtraction = () => {
    invalidate()
    setExtracting(false)
    setFile(null)
    setError('')
  }

  const applyBucket = (id: string) => {
    invalidate()
    setBucketId(id)
    setRows(null)
    setNoneFound(false)
    setResult(null)
    setFile(null)
    setError('')
    setExtracting(false)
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
    Boolean(bucketId) && file !== null && createable.length > 0 && blocked.length === 0 && !extracting && !creating

  const handleCreate = async () => {
    if (creatingRef.current || !canCreate || !file) return
    const target = bucketId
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
        patchRows([row.clientId], { error: errorMessage(e, 'Could not create this record') })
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

  const retryAttach = async (row: Row) => {
    if (!row.createdId || !file || !bucketId || attachingId) return
    const target = bucketId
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
    <div className="space-y-6 max-w-5xl">
      <p className="text-sm text-gray-600">
        Upload a policy document, invoice, or screenshot of a confirmation email. AI extracts the
        billing details and proposes a subscription or insurance record. Review and edit everything,
        then confirm which ones to create.
      </p>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        {buckets.isError && <QueryError what="buckets" onRetry={() => void buckets.refetch()} />}

        <BucketSelect
          id="ai-bucket"
          label="Bucket"
          value={bucketId}
          onChange={requestBucket}
          buckets={buckets.data ?? []}
          loading={buckets.isLoading}
          disabled={extracting || creating}
        />

        <FileDropZone
          onFiles={(files) => {
            const [source] = files
            if (source) requestFile(source)
          }}
          accept={ACCEPT}
          disabled={!bucketId || extracting || creating}
          label={!bucketId ? 'Select a bucket first' : 'Drop a document here, or browse'}
          hint="PDF (text or scanned), PNG, or JPG · max 20 MB"
          ariaLabel="Choose a document to import"
        />

        {extracting && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900"
          >
            <span className="flex items-center gap-2">
              <Loader2 size={16} className="animate-spin shrink-0" aria-hidden="true" />
              Extracting from {sourceName}… {elapsed}s
            </span>
            <button
              type="button"
              onClick={cancelExtraction}
              className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 font-medium text-blue-900 hover:bg-blue-100"
            >
              Cancel
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>

      {noneFound && (
        <div className="bg-white rounded-2xl border border-gray-200 py-10 px-6 text-center">
          <p className="text-sm text-gray-700">No records could be extracted from this document.</p>
          <p className="text-sm text-gray-600 mt-1">Try a clearer scan, or add the record by hand.</p>
        </div>
      )}

      {result && (
        <ImportResultCard
          title="Import result"
          successCount={result.created}
          successLabel="created"
          failures={attention.map((r) => ({
            label: r.fields.name?.trim() || 'Unnamed record',
            message: r.error ?? `Created, but the document did not attach: ${r.attachError ?? ''}`,
          }))}
          notes={
            attention.length > 0 ? 'Records that need attention are listed below and keep your edits.' : undefined
          }
          footer={
            <div className="flex flex-wrap gap-4 text-sm">
              {result.subscriptions > 0 && (
                <Link to={`/buckets/${result.bucketId}/subscriptions`} className="text-blue-700 underline">
                  View subscriptions
                </Link>
              )}
              {result.insurances > 0 && (
                <Link to={`/buckets/${result.bucketId}/insurances`} className="text-blue-700 underline">
                  View insurances
                </Link>
              )}
            </div>
          }
          onDismiss={() => setResult(null)}
        />
      )}

      {rows && rows.length > 0 && (
        <div className={file && previewUrl ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-6 lg:items-start' : ''}>
          <div className="space-y-4 min-w-0">
            <p className="text-sm text-gray-700">
              These values are AI suggestions. Check them against the source document.{' '}
              <span className="text-gray-600">{PRESELECT_COPY}</span>
            </p>

            <ul className="space-y-4">
              {rows.map((row, index) => {
                const { missing } = checkRow(row)
                const locked = Boolean(row.createdId)
                const label = row.fields.name?.trim() || 'Unnamed record'
                const base = row.clientId
                const partyValue = row.fields.provider_name ?? row.fields.insurer ?? ''
                return (
                  <li key={row.clientId} className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-3 flex-wrap">
                        <label className="flex items-center gap-2 text-sm text-gray-800">
                          <input
                            type="checkbox"
                            className="h-4 w-4"
                            checked={row.selected}
                            disabled={locked}
                            aria-label={`Include record ${index + 1}: ${label}`}
                            onChange={(e) => updateRow(row.clientId, { selected: e.target.checked })}
                          />
                          Include
                        </label>
                        <Field id={`${base}-type`} label="Type">
                          <select
                            id={`${base}-type`}
                            value={row.type}
                            disabled={locked}
                            onChange={(e) => updateRow(row.clientId, { type: e.target.value as Row['type'] })}
                            className="text-sm border border-gray-200 rounded-lg px-2 py-1 bg-white disabled:opacity-50"
                          >
                            <option value="subscription">Subscription</option>
                            <option value="insurance">Insurance</option>
                          </select>
                        </Field>
                      </div>
                      <ConfidenceBadge confidence={row.confidence} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Field id={`${base}-name`} label="Name">
                        <input
                          id={`${base}-name`}
                          value={row.fields.name ?? ''}
                          disabled={locked}
                          placeholder="Not detected"
                          onChange={(e) => updateFields(row.clientId, { name: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field id={`${base}-party`} label={row.type === 'insurance' ? 'Insurer' : 'Provider'}>
                        <input
                          id={`${base}-party`}
                          value={partyValue}
                          disabled={locked}
                          placeholder="Not detected"
                          onChange={(e) =>
                            updateFields(row.clientId, { provider_name: e.target.value, insurer: e.target.value })
                          }
                          className={INPUT_CLS}
                        />
                      </Field>

                      {row.type === 'insurance' && (
                        <Field id={`${base}-policy`} label="Policy number">
                          <input
                            id={`${base}-policy`}
                            value={row.fields.policy_number ?? ''}
                            disabled={locked}
                            placeholder="Optional"
                            onChange={(e) => updateFields(row.clientId, { policy_number: e.target.value })}
                            className={INPUT_CLS}
                          />
                        </Field>
                      )}

                      <Field id={`${base}-interval`} label="Billing interval">
                        <select
                          id={`${base}-interval`}
                          value={row.fields.recurring_interval ?? ''}
                          disabled={locked}
                          onChange={(e) => updateFields(row.clientId, { recurring_interval: e.target.value })}
                          className={INPUT_CLS}
                        >
                          <option value="">Not detected</option>
                          {(Object.entries(INTERVAL_LABELS) as [RecurringInterval, string][]).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <div className="grid grid-cols-2 gap-3">
                        <Field id={`${base}-amount`} label="Amount">
                          <input
                            id={`${base}-amount`}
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
                            className={INPUT_CLS}
                          />
                        </Field>
                        <Field id={`${base}-currency`} label="Currency">
                          <input
                            id={`${base}-currency`}
                            value={row.fields.currency ?? ''}
                            disabled={locked}
                            maxLength={3}
                            autoCapitalize="characters"
                            placeholder="Not detected"
                            onChange={(e) => updateFields(row.clientId, { currency: e.target.value.toUpperCase() })}
                            className={INPUT_CLS}
                          />
                        </Field>
                      </div>

                      <Field id={`${base}-category`} label="Category">
                        <input
                          id={`${base}-category`}
                          value={row.fields.category_name ?? ''}
                          disabled={locked}
                          placeholder="Optional"
                          onChange={(e) => updateFields(row.clientId, { category_name: e.target.value })}
                          className={INPUT_CLS}
                        />
                      </Field>

                      <DateField
                        label="Last payment date"
                        value={row.fields.recurring_date ?? ''}
                        onChange={(v) => updateFields(row.clientId, { recurring_date: v })}
                      />
                    </div>

                    {!locked && missing.length > 0 && (
                      <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Not detected: {missing.join(', ')}. Enter {missing.length === 1 ? 'it' : 'them'} to create
                        this record.
                      </p>
                    )}
                    {!locked && missing.length === 0 && row.confidence === 'low' && (
                      <p className="text-xs text-gray-700">Low confidence: check every field against the document.</p>
                    )}
                    {row.error && (
                      <p role="alert" className="text-sm text-red-800">
                        Not created: {row.error}. Your edits are kept, so you can try again.
                      </p>
                    )}
                    {row.attachError && (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                      >
                        <span>Created, but the document did not attach: {row.attachError}</span>
                        <button
                          type="button"
                          onClick={() => void retryAttach(row)}
                          disabled={attachingId !== null}
                          aria-busy={attachingId === row.clientId || undefined}
                          className="rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium text-red-900 hover:bg-red-100 disabled:opacity-50"
                        >
                          {attachingId === row.clientId ? 'Attaching…' : 'Retry attaching document'}
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            {rows.length > 0 && (
              <div className="flex flex-col items-end gap-2">
                {blocked.length > 0 && (
                  <p id={hintId} className="text-sm text-amber-900 text-right">
                    Fill in the missing details before creating:{' '}
                    {blocked
                      .map(({ row, missing }) => `${row.fields.name?.trim() || 'Unnamed record'} (${missing.join(', ')})`)
                      .join('; ')}
                    .
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void handleCreate()}
                  disabled={!canCreate}
                  aria-busy={creating || undefined}
                  aria-describedby={blocked.length > 0 ? hintId : undefined}
                  className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
                >
                  {creating ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                  {creating ? 'Creating…' : `Create ${createable.length} selected`}
                </button>
              </div>
            )}
          </div>

          {file && previewUrl && (
            <aside
              aria-label="Source document"
              className="mt-6 lg:mt-0 lg:sticky lg:top-4 bg-white rounded-2xl border border-gray-200 p-3 space-y-2 min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs text-gray-700 min-w-0">
                  <FileText size={13} aria-hidden="true" className="shrink-0" />
                  <span className="truncate" title={file.name}>
                    {file.name}
                  </span>
                </p>
                <a href={previewUrl} target="_blank" rel="noreferrer" className="text-xs text-blue-700 underline shrink-0">
                  Open original
                </a>
              </div>
              {isPdf ? (
                <iframe
                  title={`Preview of ${file.name}`}
                  src={previewUrl}
                  className="w-full h-[60vh] rounded-lg border border-gray-200"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={`Preview of ${file.name}`}
                  className="w-full max-h-[60vh] object-contain rounded-lg border border-gray-200 bg-gray-50"
                />
              )}
            </aside>
          )}
        </div>
      )}

      {pending && (
        <ConfirmDialog
          title="Discard extracted records?"
          message={`The ${rows?.length ?? 0} record${(rows?.length ?? 0) === 1 ? '' : 's'} on screen and your edits to them will be discarded.`}
          confirmLabel="Discard and continue"
          onConfirm={confirmPending}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  )
}
