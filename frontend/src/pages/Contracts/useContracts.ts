import { useCallback, useMemo } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { bucketsApi } from '../../api/buckets'
import { insurancesApi } from '../../api/insurances'
import { subscriptionsApi } from '../../api/subscriptions'
import { useBucketScope } from '../../state/bucketScope'
import { fromInsurance, fromSubscription, type Contract } from './model'

/** All contracts of the scoped bucket, or of every bucket when the scope is "all". */
export function useContracts() {
  const scope = useBucketScope()
  const bucketsQuery = useQuery({ queryKey: ['buckets'], queryFn: bucketsApi.list })

  const scopedBuckets = useMemo(
    () => scope.buckets.filter((b) => scope.bucketId === 'all' || b.id === scope.bucketId),
    [scope.buckets, scope.bucketId],
  )

  const subs = useQueries({
    queries: scopedBuckets.map((b) => ({
      queryKey: ['subscriptions', b.id],
      queryFn: () => subscriptionsApi.list(b.id),
    })),
  })
  const insurances = useQueries({
    queries: scopedBuckets.map((b) => ({
      queryKey: ['insurances', b.id],
      queryFn: () => insurancesApi.list(b.id),
    })),
  })
  const all = [...subs, ...insurances]

  const contracts: Contract[] = [
    ...subs.flatMap((q) => (q.data ?? []).map(fromSubscription)),
    ...insurances.flatMap((q) => (q.data ?? []).map(fromInsurance)),
  ]

  const failed = all.filter((q) => q.isError)

  return {
    ...scope,
    scopedBuckets,
    contracts,
    isLoading: bucketsQuery.isPending || all.some((q) => q.isLoading),
    isFetching: all.some((q) => q.isFetching),
    bucketsFailed: bucketsQuery.isError,
    isError: bucketsQuery.isError || failed.length > 0,
    retry: () => {
      if (bucketsQuery.isError) void bucketsQuery.refetch()
      failed.forEach((q) => void q.refetch())
    },
  }
}

/** Refetches everything that shows a contract after it changed. */
export function useRefreshContracts() {
  const qc = useQueryClient()
  return useCallback(
    () =>
      Promise.all(
        ['subscriptions', 'insurances', 'contract', 'buckets', 'dashboard', 'search'].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      ),
    [qc],
  )
}
