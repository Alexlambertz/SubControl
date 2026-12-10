import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { bucketsApi } from '../api/buckets'
import type { Bucket } from '../types'

const STORAGE_KEY = 'bucketScope'
const listeners = new Set<() => void>()

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

function write(id: string) {
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    /* storage unavailable: the choice still applies until reload */
  }
  listeners.forEach((l) => l())
}

/** Sets the scope outside React (route loaders); hooks pick the change up. */
export const setBucketScope = write

export interface BucketScope {
  bucketId: string | 'all'
  setBucketId: (id: string | 'all') => void
  buckets: Bucket[]
  bucketColor: (id: string) => string
}

export function useBucketScope(): BucketScope {
  const stored = useSyncExternalStore(subscribe, read, () => null)
  const { data } = useQuery({ queryKey: ['buckets'], queryFn: bucketsApi.list })

  const buckets = useMemo(
    () => [...(data ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [data],
  )
  const fallback = buckets.length === 1 ? buckets[0].id : 'all'
  const bucketId =
    stored === 'all' || (stored !== null && buckets.some((b) => b.id === stored)) ? stored : fallback

  const bucketColor = useCallback(
    (id: string) => {
      const i = buckets.findIndex((b) => b.id === id)
      return `var(--color-bucket-${i < 0 ? 7 : (i % 8) + 1})`
    },
    [buckets],
  )

  return { bucketId, setBucketId: write, buckets, bucketColor }
}
