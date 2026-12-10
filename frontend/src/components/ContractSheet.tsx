/** Add (no contractId) or edit a contract. Fetches the current copy before the form opens. */

import { useQuery } from '@tanstack/react-query'
import { subscriptionsApi } from '../api/subscriptions'
import { insurancesApi } from '../api/insurances'
import type { Insurance, Subscription } from '../types'
import ContractForm, { type ContractKind } from './ContractForm'
import Sheet from './Sheet'
import Skeleton from './Skeleton'
import QueryError from './QueryError'

interface Props {
  bucketId: string
  kind: ContractKind
  contractId?: string
  onClose: () => void
  onSaved: () => void
}

export default function ContractSheet({ bucketId, kind, contractId, onClose, onSaved }: Props) {
  const existing = useQuery<Subscription | Insurance>({
    queryKey: ['contract', kind, bucketId, contractId],
    queryFn: () =>
      kind === 'subscription'
        ? subscriptionsApi.get(bucketId, contractId!)
        : insurancesApi.get(bucketId, contractId!),
    enabled: !!contractId,
    // The form copies the data once, so it must never start from a cached version.
    gcTime: 0,
  })

  if (contractId && !existing.data) {
    return (
      <Sheet title="Edit contract" onClose={onClose} widthClass="max-md:h-[92dvh] md:max-w-[560px]">
        {existing.isError ? (
          <QueryError what="this contract" onRetry={() => void existing.refetch()} />
        ) : (
          <div role="status" className="space-y-5">
            <span className="sr-only">Loading contract…</span>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-12 w-full" />
              </div>
            ))}
          </div>
        )}
      </Sheet>
    )
  }

  return (
    <ContractForm
      bucketId={bucketId}
      kind={kind}
      contract={existing.data}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}
