/**
 * Confirm-and-delete for one or many contracts. Rows are deleted one by one; if
 * some fail, the dialog stays open, names them and offers to retry only those.
 */

import { useState } from 'react'
import { insurancesApi } from '../../api/insurances'
import { subscriptionsApi } from '../../api/subscriptions'
import ConfirmDialog from '../../components/ConfirmDialog'
import { errorMessage, plural, type Contract } from './model'

export interface DeleteRequest {
  title: string
  message: string
  confirmLabel: string
  contracts: Contract[]
}

interface Props {
  request: DeleteRequest
  /** Something was deleted: refresh the lists. */
  onChanged: () => void
  /** The dialog is finished; `summary` describes the outcome. */
  onDone: (summary: { ok: boolean; text: string; deletedKeys: string[] } | null) => void
}

export default function DeleteDialog({ request, onChanged, onDone }: Props) {
  const [pending, setPending] = useState(false)
  const [remaining, setRemaining] = useState(request.contracts)
  const [deleted, setDeleted] = useState<Contract[]>([])
  const [error, setError] = useState<string | null>(null)
  const total = request.contracts.length

  const run = async () => {
    setPending(true)
    setError(null)
    const done: Contract[] = []
    const failed: Contract[] = []
    const reasons: string[] = []
    for (const c of remaining) {
      try {
        const api = c.kind === 'insurance' ? insurancesApi : subscriptionsApi
        await api.delete(c.bucketId, c.id)
        done.push(c)
      } catch (e) {
        failed.push(c)
        reasons.push(`${c.name}: ${errorMessage(e, 'could not be deleted')}`)
      }
    }
    const allDeleted = [...deleted, ...done]
    if (done.length > 0) onChanged()
    setPending(false)
    if (failed.length === 0) {
      onDone({
        ok: true,
        text: total === 1 ? `Deleted ${allDeleted[0].name}.` : `Deleted ${plural(allDeleted.length, 'contract')}.`,
        deletedKeys: allDeleted.map((c) => c.key),
      })
      return
    }
    setDeleted(allDeleted)
    setRemaining(failed)
    setError(`${failed.length} of ${total} could not be deleted. ${reasons.join('; ')}`)
  }

  const cancel = () => {
    onDone(
      deleted.length > 0
        ? {
            ok: false,
            text: `Deleted ${deleted.length} of ${total}. ${plural(remaining.length, 'contract')} not deleted.`,
            deletedKeys: deleted.map((c) => c.key),
          }
        : null,
    )
  }

  return (
    <ConfirmDialog
      title={request.title}
      message={deleted.length > 0 ? `${deleted.length} of ${total} deleted. ${remaining.length} remaining.` : request.message}
      confirmLabel={error && total > 1 ? `Retry ${remaining.length}` : request.confirmLabel}
      pending={pending}
      error={error}
      onConfirm={() => void run()}
      onCancel={cancel}
    />
  )
}
