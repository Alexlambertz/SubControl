/**
 * Wallos import form: connects to a self-hosted Wallos instance and imports
 * its subscriptions into the chosen bucket.
 */

import { useId, useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { importApi } from '../../api/import'
import type { ExternalImportResult } from '../../api/import'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Field from '../../components/Field'
import ImportResultCard from '../../components/ImportResultCard'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import { ImportBucketField } from './importShared'
import { useImportBucket } from './importHelpers'
import { useElapsedSeconds } from './useElapsedSeconds'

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
  const skipId = useId()
  const bucketId = 'wallos-bucket'
  const fieldIds: Record<FieldKey, string> = {
    url: urlId,
    apiKey: keyId,
    bucket: bucketId,
  }

  const qc = useQueryClient()
  const bucket = useImportBucket()
  const [url, setUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [skipInactive, setSkipInactive] = useState(true)
  const [loading, setLoading] = useState(false)
  const [startedAt, setStartedAt] = useState(0)
  const elapsed = useElapsedSeconds(loading, startedAt)
  const [result, setResult] = useState<ExternalImportResult | null>(null)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const submittingRef = useRef(false)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submittingRef.current) return

    const trimmedUrl = url.trim()
    const trimmedKey = apiKey.trim()
    const targetBucket = bucket.bucketId
    const next: FieldErrors = {}
    if (!trimmedUrl) next.url = 'Enter the address of your Wallos instance.'
    else if (!isHttpUrl(trimmedUrl)) next.url = 'Enter a full address that starts with https:// or http://.'
    if (!trimmedKey) next.apiKey = 'Enter your Wallos API key.'
    if (!targetBucket) next.bucket = 'Choose the bucket to import into.'

    setFieldErrors(next)
    setFormError('')
    const firstInvalid = (Object.keys(fieldIds) as FieldKey[]).find((key) => next[key])
    if (firstInvalid) {
      document.getElementById(fieldIds[firstInvalid])?.focus()
      return
    }

    submittingRef.current = true
    setLoading(true)
    setStartedAt(Date.now())
    setResult(null)
    try {
      const res = await importApi.fromWallos({
        url: trimmedUrl,
        api_key: trimmedKey,
        bucket_id: targetBucket,
        skip_inactive: skipInactive,
      })
      setResult(res)
      if (res.imported > 0) {
        void qc.invalidateQueries({ queryKey: ['subscriptions', targetBucket] })
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Import failed. Check the address and API key, then try again.')
    } finally {
      submittingRef.current = false
      setLoading(false)
    }
  }

  return (
    <div className="max-w-xl space-y-5">
      <p className="text-body text-ink-soft">
        Connect to your{' '}
        <a href="https://github.com/ellite/Wallos" target="_blank" rel="noreferrer" className="font-bold text-action-text underline">
          Wallos
        </a>{' '}
        instance to import its subscriptions into a bucket. Missing companies and categories are created.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <Card className="space-y-5">
          <Field
            id={urlId}
            label="Wallos address"
            type="url"
            inputMode="url"
            autoComplete="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://wallos.example.com"
            error={fieldErrors.url}
          />

          <div className="space-y-1.5">
            <Field
              id={keyId}
              label="API key"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              required
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Your Wallos API token"
              error={fieldErrors.apiKey}
              helper="In Wallos, open Settings, then API, to find your token."
            />
            <div className="flex justify-end">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                aria-controls={keyId}
              >
                {showKey ? 'Hide key' : 'Show key'}
              </Button>
            </div>
          </div>

          {bucket.isError && <QueryError what="buckets" onRetry={bucket.refetch} />}

          <ImportBucketField id={bucketId} bucket={bucket} disabled={loading} error={fieldErrors.bucket} />

          <label className="flex cursor-pointer items-center gap-3 select-none">
            <span className="relative inline-flex h-7 w-12 shrink-0">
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
                className="absolute inset-0 rounded-full bg-field-border transition-colors peer-checked:bg-action peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-action peer-disabled:opacity-50"
              />
              <span
                aria-hidden="true"
                className="absolute top-1 left-1 size-5 rounded-full bg-surface shadow-card transition-transform peer-checked:translate-x-5"
              />
            </span>
            <span className="text-body font-bold text-ink">Skip inactive subscriptions</span>
          </label>

          <p role="note" className="text-caption text-ink-soft">
            Safe to run again: subscriptions with the same name and company that are already in this bucket are
            skipped.
          </p>

          {formError && <Notice variant="danger">{formError}</Notice>}

          <div className="flex flex-col gap-3">
            <div>
              <Button type="submit" loading={loading} disabled={loading}>
                {loading ? 'Importing…' : 'Import from Wallos'}
              </Button>
            </div>
            {loading && (
              <p role="status" className="text-body text-ink-soft">
                Importing from Wallos… {elapsed}s. Large instances can take a minute. The count appears here when
                the import finishes.
              </p>
            )}
          </div>
        </Card>
      </form>

      {result && (
        <ImportResultCard
          title="Import result"
          successCount={result.imported}
          successLabel="imported"
          notes={
            [
              result.skipped > 0 ? `${result.skipped} skipped (inactive)` : '',
              (result.duplicates ?? 0) > 0 ? `${result.duplicates} already in this bucket` : '',
            ]
              .filter(Boolean)
              .join(' · ') || undefined
          }
          failures={result.failed.map((f) => ({ label: f.name, message: f.error }))}
        />
      )}
    </div>
  )
}
