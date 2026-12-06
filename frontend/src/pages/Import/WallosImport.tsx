/**
 * Wallos import form — connects to a self-hosted Wallos instance and
 * imports its subscriptions into a chosen SubControl bucket.
 */

import { useId, useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { importApi } from '../../api/import'
import type { ExternalImportResult } from '../../api/import'
import ImportResultCard from '../../components/ImportResultCard'
import QueryError from '../../components/QueryError'
import { BucketSelect } from './importShared'
import { INPUT_CLS, useBuckets } from './importHelpers'

type FieldKey = 'url' | 'apiKey' | 'bucket'
type FieldErrors = Partial<Record<FieldKey, string>>

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export default function WallosImport() {
  const urlId = useId()
  const keyId = useId()
  const keyHelpId = useId()
  const skipId = useId()
  const fieldIds: Record<FieldKey, string> = {
    url: urlId,
    apiKey: keyId,
    bucket: 'wallos-bucket',
  }

  const qc = useQueryClient()
  const buckets = useBuckets()
  const [url, setUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [bucketId, setBucketId] = useState('')
  const [skipInactive, setSkipInactive] = useState(true)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<ExternalImportResult | null>(null)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const submittingRef = useRef(false)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submittingRef.current) return

    const trimmedUrl = url.trim()
    const trimmedKey = apiKey.trim()
    const next: FieldErrors = {}
    if (!trimmedUrl) next.url = 'Enter the address of your Wallos instance.'
    else if (!isHttpUrl(trimmedUrl)) next.url = 'Enter a full address that starts with https:// or http://.'
    if (!trimmedKey) next.apiKey = 'Enter your Wallos API key.'
    if (!bucketId) next.bucket = 'Choose the bucket to import into.'

    setFieldErrors(next)
    setFormError('')
    const firstInvalid = (Object.keys(fieldIds) as FieldKey[]).find((key) => next[key])
    if (firstInvalid) {
      document.getElementById(fieldIds[firstInvalid])?.focus()
      return
    }

    submittingRef.current = true
    setLoading(true)
    setResult(null)
    try {
      const res = await importApi.fromWallos({
        url: trimmedUrl,
        api_key: trimmedKey,
        bucket_id: bucketId,
        skip_inactive: skipInactive,
      })
      setResult(res)
      if (res.imported > 0) {
        void qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Import failed. Check the address and API key, then try again.')
    } finally {
      submittingRef.current = false
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-xl">
      <p className="text-sm text-gray-600">
        Connect to your{' '}
        <a
          href="https://github.com/ellite/Wallos"
          target="_blank"
          rel="noreferrer"
          className="text-blue-700 underline"
        >
          Wallos
        </a>{' '}
        instance to import its subscriptions into a SubControl bucket. Each Wallos subscription
        becomes a subscription in the bucket, and missing providers and categories are created.
      </p>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white rounded-2xl border border-gray-200 p-6 space-y-5"
      >
        <div>
          <label htmlFor={urlId} className="block text-sm font-medium text-gray-700 mb-1">
            Wallos URL <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <input
            id={urlId}
            type="url"
            inputMode="url"
            autoComplete="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://wallos.example.com"
            aria-invalid={fieldErrors.url ? true : undefined}
            aria-describedby={fieldErrors.url ? `${urlId}-error` : undefined}
            className={INPUT_CLS}
          />
          {fieldErrors.url && (
            <p id={`${urlId}-error`} className="text-xs text-red-700 mt-1">
              {fieldErrors.url}
            </p>
          )}
        </div>

        <div>
          <label htmlFor={keyId} className="block text-sm font-medium text-gray-700 mb-1">
            API key <span className="text-red-600" aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <input
              id={keyId}
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              required
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Your Wallos API token"
              aria-invalid={fieldErrors.apiKey ? true : undefined}
              aria-describedby={
                [keyHelpId, fieldErrors.apiKey ? `${keyId}-error` : null].filter(Boolean).join(' ')
              }
              className={`${INPUT_CLS} pr-14`}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              aria-controls={keyId}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-3 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100"
            >
              {showKey ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.apiKey && (
            <p id={`${keyId}-error`} className="text-xs text-red-700 mt-1">
              {fieldErrors.apiKey}
            </p>
          )}
          <p id={keyHelpId} className="text-xs text-gray-600 mt-1">
            In Wallos, open Settings, then API, to find your token.
          </p>
        </div>

        {buckets.isError && <QueryError what="buckets" onRetry={() => void buckets.refetch()} />}

        <BucketSelect
          id="wallos-bucket"
          label="Import into bucket"
          value={bucketId}
          onChange={setBucketId}
          buckets={buckets.data ?? []}
          loading={buckets.isLoading}
          disabled={loading}
          error={fieldErrors.bucket}
        />

        <label className="flex items-center gap-3 cursor-pointer select-none">
          <span className="relative inline-flex w-10 h-6 shrink-0">
            <input
              id={skipId}
              type="checkbox"
              role="switch"
              checked={skipInactive}
              onChange={(e) => setSkipInactive(e.target.checked)}
              disabled={loading}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-gray-300 transition-colors peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-600 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50"
            />
            <span
              aria-hidden="true"
              className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4"
            />
          </span>
          <span className="text-sm text-gray-800">Skip inactive subscriptions</span>
        </label>

        <p role="note" className="text-xs text-gray-500">
          Safe to run again: subscriptions with the same name and provider that are already in this
          bucket are skipped.
        </p>

        {formError && (
          <p role="alert" className="text-sm text-red-700 flex items-start gap-2">
            <AlertCircle size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{formError}</span>
          </p>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="submit"
            disabled={loading}
            aria-busy={loading || undefined}
            className="self-start flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 disabled:opacity-50 transition"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Importing…
              </>
            ) : (
              'Import from Wallos'
            )}
          </button>
          {loading && (
            <p role="status" className="text-sm text-gray-700">
              Importing from Wallos. Large instances can take a minute. The count appears here when the import
              finishes.
            </p>
          )}
        </div>
      </form>

      {result && (
        <ImportResultCard
          title="Import result"
          successCount={result.imported}
          successLabel="imported"
          notes={[
            result.skipped > 0 ? `${result.skipped} skipped (inactive)` : '',
            (result.duplicates ?? 0) > 0 ? `${result.duplicates} already in this bucket` : '',
          ]
            .filter(Boolean)
            .join(' · ') || undefined}
          failures={result.failed.map((f) => ({ label: f.name, message: f.error }))}
        />
      )}
    </div>
  )
}
