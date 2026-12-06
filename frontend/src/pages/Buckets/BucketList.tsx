/**
 * Bucket list page — CRUD for buckets.
 */

import { useId, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, FolderOpen } from 'lucide-react'
import { bucketsApi } from '../../api/buckets'
import { subscriptionsApi } from '../../api/subscriptions'
import ConfirmDialog from '../../components/ConfirmDialog'
import QueryError from '../../components/QueryError'
import type { Bucket } from '../../types'

export default function BucketList() {
  const qc = useQueryClient()
  const newNameId = useId()
  const editNameId = useId()
  const editErrorId = useId()
  const [newName, setNewName] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editLocalError, setEditLocalError] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Bucket | null>(null)

  const { data: buckets = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })

  /** Counted only for the bucket being deleted, so the confirm can say how much goes. */
  const deleteCount = useQuery({
    queryKey: ['subscriptions', deleteTarget?.id],
    queryFn: () => subscriptionsApi.list(deleteTarget!.id),
    enabled: !!deleteTarget,
  })

  const createMut = useMutation({
    mutationFn: (name: string) => bucketsApi.create(name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['buckets'] })
      setNewName('')
    },
  })

  const updateMut = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      bucketsApi.update(id, name),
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

  const createError = createMut.isError
    ? createMut.error instanceof Error
      ? createMut.error.message
      : 'Could not create the bucket.'
    : ''
  const updateError = editLocalError
    || (updateMut.isError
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

  const deleteScope = deleteCount.isSuccess
    ? `${deleteCount.data.length} subscription${deleteCount.data.length === 1 ? '' : 's'}`
    : 'all its subscriptions'

  return (
    <div className="space-y-6">
      {/* Create form */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">New bucket</h2>
        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (newName.trim() && !createMut.isPending) createMut.mutate(newName.trim())
          }}
        >
          <label htmlFor={newNameId} className="sr-only">
            Bucket name
          </label>
          <input
            id={newNameId}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Bucket name…"
            aria-invalid={createMut.isError || undefined}
            className="flex-1 min-w-0 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
          <button
            type="submit"
            disabled={createMut.isPending || !newName.trim()}
            className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
          >
            <Plus size={16} aria-hidden="true" />
            {createMut.isPending ? 'Creating…' : 'Create'}
          </button>
        </form>
        {createError && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {createError}
          </p>
        )}
      </div>

      {/* List */}
      {isLoading ? (
        <div role="status" className="text-gray-500 text-center py-8">Loading…</div>
      ) : isError ? (
        <QueryError what="buckets" onRetry={() => refetch()} />
      ) : (
        <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
          {buckets.length === 0 ? (
            <p className="py-8 text-center text-gray-500 text-sm">
              No buckets yet. Create one above.
            </p>
          ) : (
            buckets.map((bucket) =>
              editId === bucket.id ? (
                <form
                  key={bucket.id}
                  className="flex flex-col gap-1 px-5 py-4"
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
                  <div className="flex gap-2">
                    <label htmlFor={editNameId} className="sr-only">
                      Rename {bucket.name}
                    </label>
                    <input
                      id={editNameId}
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault()
                          cancelEdit()
                        }
                      }}
                      aria-invalid={!!updateError || undefined}
                      aria-describedby={updateError ? editErrorId : undefined}
                      className="flex-1 min-w-0 border border-gray-200 rounded-lg px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={updateMut.isPending}
                      className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg disabled:opacity-50"
                    >
                      {updateMut.isPending ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={updateMut.isPending}
                      className="text-xs text-gray-700 px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                  {updateError && (
                    <p id={editErrorId} role="alert" className="text-xs text-red-700">
                      {updateError}
                    </p>
                  )}
                </form>
              ) : (
                <div
                  key={bucket.id}
                  className="relative flex items-center justify-between gap-3 px-5 py-4 hover:bg-gray-50 transition"
                >
                  <Link
                    to={`/buckets/${bucket.id}/subscriptions`}
                    className="flex items-center gap-2 min-w-0 text-sm font-medium text-gray-800 after:absolute after:inset-0 after:rounded-none"
                  >
                    <FolderOpen size={16} className="text-gray-500 shrink-0" aria-hidden="true" />
                    <span className="truncate">{bucket.name}</span>
                    {bucket.subscription_count != null && (
                      <span className="shrink-0 text-xs font-normal text-gray-500">
                        {bucket.subscription_count} subscription{bucket.subscription_count === 1 ? '' : 's'}
                        {bucket.insurance_count
                          ? ` · ${bucket.insurance_count} insurance${bucket.insurance_count === 1 ? '' : 's'}`
                          : ''}
                      </span>
                    )}
                  </Link>
                  <div className="relative z-10 flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(bucket)}
                      aria-label={`Rename ${bucket.name}`}
                      title="Rename"
                      className="p-2.5 text-gray-500 hover:text-blue-600 rounded-lg transition"
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteMut.reset()
                        setDeleteTarget(bucket)
                      }}
                      aria-label={`Delete ${bucket.name}`}
                      title="Delete"
                      className="p-2.5 text-gray-500 hover:text-red-600 rounded-lg transition"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ),
            )
          )}
        </div>
      )}

      {/* Confirm delete dialog */}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete bucket"
          message={`Delete "${deleteTarget.name}" and ${deleteScope}? This cannot be undone.`}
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
