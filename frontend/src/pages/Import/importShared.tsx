/**
 * Shared import-panel components: confidence badge and bucket picker.
 */

import { Link } from 'react-router-dom'
import type { AiConfidence, Bucket } from '../../types'

const CONFIDENCE_STYLE: Record<AiConfidence, string> = {
  high: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  medium: 'bg-amber-50 text-amber-800 border-amber-200',
  low: 'bg-gray-100 text-gray-700 border-gray-300',
}

export function ConfidenceBadge({ confidence }: { confidence: AiConfidence }) {
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border ${CONFIDENCE_STYLE[confidence]}`}>
      {confidence} confidence
    </span>
  )
}

interface BucketSelectProps {
  id: string
  label: string
  value: string
  onChange: (bucketId: string) => void
  buckets: Bucket[]
  loading?: boolean
  disabled?: boolean
  error?: string
}

export function BucketSelect({
  id,
  label,
  value,
  onChange,
  buckets,
  loading = false,
  disabled = false,
  error,
}: BucketSelectProps) {
  const errorId = `${id}-error`
  const placeholder = loading ? 'Loading buckets…' : buckets.length > 0 ? 'Select a bucket…' : 'No buckets yet'
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        {label} <span className="text-red-600" aria-hidden="true">*</span>
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || loading}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none bg-white disabled:opacity-50"
      >
        <option value="">{placeholder}</option>
        {buckets.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      {error ? (
        <p id={errorId} className="text-xs text-red-700 mt-1">
          {error}
        </p>
      ) : null}
      {!loading && buckets.length === 0 ? (
        <p className="text-xs text-gray-600 mt-1">
          Create a bucket on the{' '}
          <Link to="/buckets" className="text-blue-700 underline">
            Buckets
          </Link>{' '}
          page first.
        </p>
      ) : null}
    </div>
  )
}
