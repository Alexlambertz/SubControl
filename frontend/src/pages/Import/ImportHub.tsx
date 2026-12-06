/**
 * Import Hub — tabbed page for all subscription import sources.
 *
 * Adding a new importer:
 *   1. Create its component in this directory.
 *   2. Add an entry to the TABS array below.
 */

import { useRef, useState, type KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FileText, Globe, Download, Shield, Sparkles } from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import { insurancesApi } from '../../api/insurances'
import FileDropZone from '../../components/FileDropZone'
import ImportResultCard from '../../components/ImportResultCard'
import QueryError from '../../components/QueryError'
import WallosImport from './WallosImport'
import FindInsurancesPanel from './FindInsurancesPanel'
import AiDocumentImportPanel from './AiDocumentImportPanel'
import { BucketSelect } from './importShared'
import { useBuckets } from './importHelpers'
import type { ImportResult } from '../../types'

// ---------------------------------------------------------------------------
// Tab definition — extend here for future importers/exporters
// ---------------------------------------------------------------------------

const TABS = [
  { id: 'ai-document',     label: 'AI Document Import', icon: Sparkles },
  { id: 'csv',             label: 'CSV Import',         icon: FileText },
  { id: 'wallos',          label: 'Wallos',             icon: Globe },
  { id: 'find-insurances', label: 'Find Insurances',    icon: Shield },
  { id: 'export',          label: 'Export',             icon: Download },
] as const

type TabId = (typeof TABS)[number]['id']

const DEFAULT_TAB: TabId = 'ai-document'

function isTabId(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value)
}

// ---------------------------------------------------------------------------
// Inline CSV import panel (standalone variant — no modal wrapper)
// ---------------------------------------------------------------------------

function CsvImportPanel() {
  const qc = useQueryClient()
  const buckets = useBuckets()
  const [bucketId, setBucketId] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState('')
  const busyRef = useRef(false)

  const handleFile = async (file: File) => {
    if (!bucketId || busyRef.current) return
    busyRef.current = true
    setLoading(true)
    setError('')
    setResult(null)
    try {
      const res = await subscriptionsApi.importCsv(bucketId, file)
      setResult(res)
      if (res.imported > 0) {
        void qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Import failed')
    } finally {
      busyRef.current = false
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-xl">
      <p className="text-sm text-gray-600">
        Upload a CSV file to bulk-import subscriptions into a bucket. Providers and
        categories are created automatically.
      </p>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        {buckets.isError && <QueryError what="buckets" onRetry={() => void buckets.refetch()} />}

        <BucketSelect
          id="csv-bucket"
          label="Import into bucket"
          value={bucketId}
          onChange={setBucketId}
          buckets={buckets.data ?? []}
          loading={buckets.isLoading}
          disabled={loading}
        />

        <FileDropZone
          onFiles={(files) => {
            const [file] = files
            if (file) void handleFile(file)
          }}
          accept=".csv,text/csv"
          disabled={!bucketId || loading}
          label={bucketId ? 'Drop a CSV file here, or browse' : 'Select a bucket first'}
          hint="Columns: name, provider, recurring_interval, recurring_date, amount, currency, category"
          ariaLabel="Choose a CSV file to import"
        />

        {loading && (
          <p role="status" className="text-sm text-gray-700 text-center">
            Importing…
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>

      {result && (
        <ImportResultCard
          title="Import result"
          successCount={result.imported}
          successLabel={`subscription${result.imported === 1 ? '' : 's'} imported`}
          failures={result.failed.map((f) => ({ label: `Row ${f.row + 1}`, message: f.error }))}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Export panel
// ---------------------------------------------------------------------------

type ExportKind = 'subscriptions' | 'insurances'

function ExportPanel() {
  const buckets = useBuckets()
  const [downloading, setDownloading] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const busyRef = useRef(false)

  const handleExport = async (kind: ExportKind, bucketId: string, bucketName: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setDownloading(`${bucketId}:${kind}`)
    setErrors((prev) => ({ ...prev, [bucketId]: '' }))
    try {
      if (kind === 'subscriptions') {
        await subscriptionsApi.exportCsv(bucketId, bucketName)
      } else {
        await insurancesApi.exportCsv(bucketId, bucketName)
      }
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Export failed'
      setErrors((prev) => ({ ...prev, [bucketId]: `Could not export ${kind} for ${bucketName}: ${message}` }))
    } finally {
      busyRef.current = false
      setDownloading(null)
    }
  }

  const list = buckets.data ?? []
  const KINDS: ExportKind[] = ['subscriptions', 'insurances']

  return (
    <div className="max-w-xl space-y-6">
      <p className="text-sm text-gray-600">
        Download a bucket&apos;s subscriptions or insurances as a CSV file. The subscriptions
        file uses the same columns as CSV import, so it can be imported into another bucket.
      </p>

      <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
        {buckets.isLoading ? (
          <div aria-busy="true" aria-label="Loading buckets" className="px-5 py-4 space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center justify-between animate-pulse">
                <div className="h-4 w-32 rounded bg-gray-200" />
                <div className="h-8 w-44 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        ) : buckets.isError ? (
          <div className="p-5">
            <QueryError what="buckets" onRetry={() => void buckets.refetch()} />
          </div>
        ) : list.length === 0 ? (
          <div className="py-8 px-5 text-center space-y-2">
            <p className="text-sm text-gray-700">No buckets yet.</p>
            <Link to="/buckets" className="text-sm text-blue-700 underline">
              Create a bucket
            </Link>
          </div>
        ) : (
          list.map((bucket) => (
            <div key={bucket.id} className="px-5 py-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-medium text-gray-800">{bucket.name}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {KINDS.map((kind) => {
                    const busy = downloading === `${bucket.id}:${kind}`
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => void handleExport(kind, bucket.id, bucket.name)}
                        disabled={downloading !== null}
                        aria-busy={busy || undefined}
                        aria-label={`Download ${bucket.name} ${kind} as CSV`}
                        className="flex items-center gap-2 text-sm px-3 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 hover:border-gray-300 disabled:opacity-50 transition"
                      >
                        <Download size={14} aria-hidden="true" />
                        {busy ? 'Downloading…' : kind === 'subscriptions' ? 'Subscriptions' : 'Insurances'}
                      </button>
                    )
                  })}
                </div>
              </div>
              {errors[bucket.id] ? (
                <p role="alert" className="text-sm text-red-700">
                  {errors[bucket.id]}
                </p>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

export default function ImportHub() {
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const activeTab: TabId = isTabId(requested) ? requested : DEFAULT_TAB
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const selectTab = (id: TabId) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (id === DEFAULT_TAB) next.delete('tab')
      else next.set('tab', id)
      return next
    })
  }

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TABS.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    selectTab(TABS[nextIndex].id)
    tabRefs.current[nextIndex]?.focus()
  }

  return (
    <div className="space-y-6">
      {/* Tab bar: wraps onto extra rows on narrow screens instead of overflowing */}
      <div
        role="tablist"
        aria-label="Import and export sources"
        className="flex flex-wrap gap-1 bg-gray-100 rounded-xl p-1 w-full sm:w-fit"
      >
        {TABS.map(({ id, label, icon: Icon }, index) => {
          const active = activeTab === id
          return (
            <button
              key={id}
              ref={(el) => {
                tabRefs.current[index] = el
              }}
              type="button"
              role="tab"
              id={`import-tab-${id}`}
              aria-selected={active}
              aria-controls={`import-panel-${id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-sm font-medium transition ${
                active
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>

      <div role="tabpanel" id={`import-panel-${activeTab}`} aria-labelledby={`import-tab-${activeTab}`}>
        {activeTab === 'csv' && <CsvImportPanel />}
        {activeTab === 'wallos' && <WallosImport />}
        {activeTab === 'find-insurances' && <FindInsurancesPanel />}
        {activeTab === 'ai-document' && <AiDocumentImportPanel />}
        {activeTab === 'export' && <ExportPanel />}
      </div>
    </div>
  )
}
