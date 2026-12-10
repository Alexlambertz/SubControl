/**
 * Shared import-panel pieces: the "Suggested" and confidence labels for AI
 * proposals, and the inline bucket field (shown only when the scope is "all").
 */

import type { AiConfidence } from '../../types'
import { BucketChip } from '../../components/Chip'
import Field from '../../components/Field'
import type { ImportBucket } from './importHelpers'

export function SuggestedBadge() {
  return (
    <span className="rounded-full bg-ground-deep px-2.5 py-0.5 text-caption font-bold text-ink">
      Suggested
    </span>
  )
}

const CONFIDENCE_CLS: Record<AiConfidence, string> = {
  high: 'bg-success-soft text-success',
  medium: 'bg-warning-soft text-warning',
  low: 'bg-ground-deep text-ink-soft',
}

const CONFIDENCE_LABEL: Record<AiConfidence, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Check this',
}

export function ConfidenceBadge({ confidence }: { confidence: AiConfidence }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${CONFIDENCE_CLS[confidence]}`}>
      {CONFIDENCE_LABEL[confidence]}
    </span>
  )
}

interface BucketFieldProps {
  id: string
  bucket: ImportBucket
  /** Overrides the plain pick, e.g. to confirm before discarding rows. */
  onPick?: (id: string) => void
  disabled?: boolean
  error?: string
}

/**
 * "Bucket" target. With a bucket in scope it is shown as read-only identity;
 * with the scope on "All buckets" the panel asks for it inline.
 */
export function ImportBucketField({ id, bucket, onPick, disabled = false, error }: BucketFieldProps) {
  if (bucket.scoped) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-caption font-bold text-ink">Bucket</span>
        <BucketChip name={bucket.name} color={bucket.color} />
      </div>
    )
  }

  if (bucket.isError) {
    return (
      <p role="alert" className="text-caption font-bold text-danger">
        Couldn’t load buckets.{' '}
        <button type="button" onClick={bucket.refetch} className="underline">
          Try again
        </button>
      </p>
    )
  }

  const placeholder = bucket.loading
    ? 'Loading buckets…'
    : bucket.buckets.length > 0
      ? 'Choose a bucket'
      : 'No buckets yet'

  return (
    <Field
      as="select"
      id={id}
      label="Bucket"
      value={bucket.bucketId}
      onChange={(e) => (onPick ?? bucket.pick)(e.target.value)}
      disabled={disabled || bucket.loading}
      error={error}
      helper={
        !bucket.loading && bucket.buckets.length === 0
          ? 'Buckets keep contracts apart, like Household and Business. Create one in Settings first.'
          : undefined
      }
    >
      <option value="">{placeholder}</option>
      {bucket.buckets.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </Field>
  )
}
