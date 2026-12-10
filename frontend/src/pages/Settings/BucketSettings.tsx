/**
 * Buckets: create, rename inline, export CSV, delete (admin only).
 * Colour dot = bucket identity (never state). Delete names what is removed.
 */

import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Pencil, Plus, Trash2 } from 'lucide-react'
import { bucketsApi } from '../../api/buckets'
import { subscriptionsApi } from '../../api/subscriptions'
import { insurancesApi } from '../../api/insurances'
import { useAuth } from '../../auth/AuthContext'
import { useBucketScope } from '../../state/bucketScope'
import Button from '../../components/Button'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyState from '../../components/EmptyState'
import Field from '../../components/Field'
import Icon from '../../components/Icon'
import IconButton from '../../components/IconButton'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import Skeleton from '../../components/Skeleton'
import type { Bucket } from '../../types'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** "3 subscriptions · 1 insurance", or "No contracts yet" when both counts are zero. */
function countsLabel(b: Bucket): string {
  const parts: string[] = []
  if (b.subscription_count != null) parts.push(plural(b.subscription_count, 'subscription'))
  if (b.insurance_count) parts.push(plural(b.insurance_count, 'insurance'))
  if (parts.length === 0) return ''
  if (b.subscription_count === 0 && !b.insurance_count) return 'No contracts yet'
  return parts.join(' · ')
}

/** What the delete confirm says is removed, using the counts already on the list. */
function deleteMessage(b: Bucket): string {
  const contracts = [
    b.subscription_count ? plural(b.subscription_count, 'subscription') : null,
    b.insurance_count ? plural(b.insurance_count, 'insurance') : null,
  ].filter(Boolean)
  const what =
    b.subscription_count == null && b.insurance_count == null
      ? 'all its contracts'
      : contracts.length
        ? `its ${contracts.join(' and ')}`
        : null
  return what
    ? `Delete "${b.name}" and ${what}? This cannot be undone.`
    : `Delete "${b.name}"? This cannot be undone.`
}

export default function BucketSettings() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const isAdmin = !!user?.is_admin
  const { bucketColor } = useBucketScope()
  const newNameId = useId()
  const editNameId = useId()
  const newInputRef = useRef<HTMLInputElement>(null)
  const [newName, setNewName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editLocalError, setEditLocalError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Bucket | null>(null)

  const { data: buckets = [], isPending, isError, refetch } = useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })

  const createMut = useMutation({
    mutationFn: (name: string) => bucketsApi.create(name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buckets'] })
      setNewName('')
    },
  })

  const updateMut = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => bucketsApi.update(id, name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buckets'] })
      setEditId(null)
    },
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => bucketsApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buckets'] })
      qc.invalidateQueries({ queryKey: ['subscriptions'] })
      setDeleteTarget(null)
    },
  })

  const exportMut = useMutation({
    mutationFn: async (bucket: Bucket) => {
      await subscriptionsApi.exportCsv(bucket.id, bucket.name)
      if (bucket.insurance_count) await insurancesApi.exportCsv(bucket.id, bucket.name)
    },
  })

  const createError = createMut.isError
    ? createMut.error instanceof Error
      ? createMut.error.message
      : 'Could not create the bucket.'
    : ''
  const updateError =
    editLocalError ||
    (updateMut.isError
      ? updateMut.error instanceof Error
        ? updateMut.error.message
        : 'Could not rename the bucket.'
      : '')

  const startEdit = (bucket: Bucket) => {
    updateMut.reset()
    setEditLocalError('')
    setEditId(bucket.id)
    setEditName(bucket.name)
  }

  const cancelEdit = () => {
    updateMut.reset()
    setEditLocalError('')
    setEditId(null)
  }

  const closeDelete = () => {
    deleteMut.reset()
    setDeleteTarget(null)
  }

  return (
    <div className="space-y-4">
      {/* Create */}
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault()
          if (newName.trim() && !createMut.isPending) createMut.mutate(newName.trim())
        }}
      >
        <Field
          ref={newInputRef}
          id={newNameId}
          label="New bucket"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Bucket name…"
          error={createError || null}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={!newName.trim()} loading={createMut.isPending} className="sm:min-w-32">
          <Icon icon={Plus} />
          {createMut.isPending ? 'Creating…' : 'Create'}
        </Button>
      </form>

      {exportMut.isError && (
        <Notice variant="danger">Couldn’t export {exportMut.variables?.name}. Try again.</Notice>
      )}

      {/* List */}
      {isPending ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">Loading buckets…</span>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : isError ? (
        <QueryError what="buckets" onRetry={() => refetch()} />
      ) : buckets.length === 0 ? (
        <EmptyState
          action={
            <Button variant="secondary" onClick={() => newInputRef.current?.focus()}>
              Create a bucket
            </Button>
          }
        >
          No buckets yet. Buckets keep contracts apart, like Household and Business.
        </EmptyState>
      ) : (
        <div className="divide-y divide-hairline overflow-hidden rounded-card bg-surface shadow-card">
          {buckets.map((bucket) =>
            editId === bucket.id ? (
              <form
                key={bucket.id}
                className="flex flex-col gap-2 px-4 py-3 sm:px-5"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault()
                  if (updateMut.isPending) return
                  const name = editName.trim()
                  if (!name) {
                    setEditLocalError('Enter a bucket name.')
                    return
                  }
                  setEditLocalError('')
                  updateMut.mutate({ id: bucket.id, name })
                }}
              >
                <div className="flex flex-wrap items-end gap-2">
                  <Field
                    id={editNameId}
                    label={`Rename ${bucket.name}`}
                    hideLabel
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault()
                        cancelEdit()
                      }
                    }}
                    error={updateError || null}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" size="sm" loading={updateMut.isPending}>
                    {updateMut.isPending ? 'Saving…' : 'Save'}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={cancelEdit} disabled={updateMut.isPending}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <div key={bucket.id} className="flex items-center gap-3 px-4 py-3 max-[359px]:flex-wrap sm:px-5">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: bucketColor(bucket.id) }}
                />
                <div className="min-w-0 flex-1 max-[359px]:basis-[calc(100%-1.5rem)]">
                  <Link
                    to={`/contracts?bucket=${bucket.id}`}
                    className="block truncate text-body font-bold text-ink hover:underline pointer-coarse:py-3"
                  >
                    {bucket.name}
                  </Link>
                  {countsLabel(bucket) && (
                    <p className="text-caption text-ink-soft">{countsLabel(bucket)}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center max-[359px]:ml-auto">
                  <IconButton
                    onClick={() => {
                      exportMut.reset()
                      exportMut.mutate(bucket)
                    }}
                    disabled={exportMut.isPending && exportMut.variables?.id === bucket.id}
                    aria-label={`Export ${bucket.name} as CSV`}
                    title="Export CSV"
                  >
                    <Icon icon={Download} />
                  </IconButton>
                  <IconButton
                    onClick={() => startEdit(bucket)}
                    aria-label={`Rename ${bucket.name}`}
                    title="Rename"
                  >
                    <Icon icon={Pencil} />
                  </IconButton>
                  {isAdmin && (
                    <IconButton
                      onClick={() => {
                        deleteMut.reset()
                        setDeleteTarget(bucket)
                      }}
                      aria-label={`Delete ${bucket.name}`}
                      title="Delete"
                      className="hover:text-danger"
                    >
                      <Icon icon={Trash2} />
                    </IconButton>
                  )}
                </div>
              </div>
            ),
          )}
        </div>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete bucket"
          message={deleteMessage(deleteTarget)}
          confirmLabel="Delete"
          danger
          pending={deleteMut.isPending}
          error={
            deleteMut.isError
              ? deleteMut.error instanceof Error
                ? deleteMut.error.message
                : 'Could not delete the bucket.'
              : null
          }
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          onCancel={closeDelete}
        />
      )}
    </div>
  )
}
