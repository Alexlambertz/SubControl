/**
 * Non-component helpers shared by the import panels: the bucket target
 * (from the global scope, or asked for inline when the scope is "all"),
 * the pre-selection rule, and the copy that states the rule.
 */

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { bucketsApi } from '../../api/buckets'
import { useBucketScope } from '../../state/bucketScope'
import type { AiConfidence, Bucket } from '../../types'

export const PRESELECT_COPY = 'Pre-selected: high confidence only. Check every row before continuing.'

export function isPreselected(confidence: AiConfidence): boolean {
  return confidence === 'high'
}

export function useBuckets() {
  return useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })
}

export interface ImportBucket {
  /** The bucket every import in this panel targets; '' when none is chosen. */
  bucketId: string
  /** True when the global scope already names a bucket (no inline choice needed). */
  scoped: boolean
  /** Inline choice, used only when the scope is "all". */
  pick: (id: string) => void
  buckets: Bucket[]
  loading: boolean
  isError: boolean
  refetch: () => void
  name: string
  color: string
}

/** The bucket target for an import panel: scope first, inline choice when the scope is "all". */
export function useImportBucket(): ImportBucket {
  const scope = useBucketScope()
  const query = useBuckets()
  const [picked, setPicked] = useState('')
  const scoped = scope.bucketId !== 'all'
  const bucketId = scoped ? scope.bucketId : picked
  const name = scope.buckets.find((b) => b.id === bucketId)?.name ?? ''
  return {
    bucketId,
    scoped,
    pick: setPicked,
    buckets: scope.buckets,
    loading: query.isLoading,
    isError: query.isError,
    refetch: () => void query.refetch(),
    name,
    color: bucketId ? scope.bucketColor(bucketId) : 'var(--color-ink-muted)',
  }
}
