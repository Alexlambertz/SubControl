/**
 * User list page — admin only.
 *
 * Shows all users with:
 *  - Admin badge + toggle to grant/revoke admin (cannot revoke own admin)
 *  - Bucket-access modal: shows all buckets with checkboxes per user
 *  - Delete button with confirmation
 */

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2, ShieldCheck, FolderKey } from 'lucide-react'
import { usersApi } from '../../api/users'
import { bucketsApi } from '../../api/buckets'
import { useAuth } from '../../auth/AuthContext'
import ConfirmDialog from '../../components/ConfirmDialog'
import Modal from '../../components/Modal'
import QueryError from '../../components/QueryError'
import type { Bucket, User } from '../../types'

// ---------------------------------------------------------------------------
// Bucket-access modal
// ---------------------------------------------------------------------------

function BucketAccessModal({
  user,
  onClose,
}: {
  user: User
  onClose: () => void
}) {
  const qc = useQueryClient()

  const bucketsQuery = useQuery<Bucket[]>({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })

  const assignedQuery = useQuery<string[]>({
    queryKey: ['user-buckets', user.id],
    queryFn: () => usersApi.getBuckets(user.id),
  })

  const toggleMut = useMutation({
    mutationFn: ({ bucketId, assign }: { bucketId: string; assign: boolean }) =>
      assign
        ? bucketsApi.assignUser(bucketId, user.id)
        : bucketsApi.removeUser(bucketId, user.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['user-buckets', user.id] }),
  })

  const allBuckets = bucketsQuery.data ?? []
  const assignedIds = assignedQuery.data ?? []
  const loadFailed = bucketsQuery.isError || assignedQuery.isError

  return (
    <Modal
      title={`Bucket access for ${user.username}`}
      onClose={onClose}
      busy={toggleMut.isPending}
      widthClass="max-w-sm"
    >
      <div className="px-6 py-3 max-h-72 overflow-y-auto">
        {loadFailed ? (
          <QueryError
            what="bucket access"
            onRetry={() => {
              bucketsQuery.refetch()
              assignedQuery.refetch()
            }}
          />
        ) : bucketsQuery.isPending || assignedQuery.isPending ? (
          <p className="text-sm text-gray-500 py-4 text-center">Loading…</p>
        ) : allBuckets.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 text-center">No buckets exist yet.</p>
        ) : (
          <>
            {toggleMut.isError ? (
              <p role="alert" className="text-sm text-red-700 mb-2">
                Couldn’t update bucket access. Try again.
              </p>
            ) : null}
            <ul className="space-y-1">
              {allBuckets.map((bucket) => {
                const assigned = assignedIds.includes(bucket.id)
                return (
                  <li key={bucket.id}>
                    <label className="flex items-center gap-3 px-2 py-2.5 rounded-lg hover:bg-gray-50 cursor-pointer transition select-none">
                      <input
                        type="checkbox"
                        checked={assigned}
                        disabled={toggleMut.isPending}
                        onChange={() =>
                          toggleMut.mutate({ bucketId: bucket.id, assign: !assigned })
                        }
                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-50"
                      />
                      <span className="text-sm text-gray-700">{bucket.name}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      <div className="px-6 py-3 border-t border-gray-100">
        <button
          type="button"
          onClick={onClose}
          disabled={toggleMut.isPending}
          className="w-full py-2.5 text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition disabled:opacity-50"
        >
          Done
        </button>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function UserList() {
  const qc = useQueryClient()
  const { user: me } = useAuth()
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)
  const [bucketTarget, setBucketTarget] = useState<User | null>(null)

  const usersQuery = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: usersApi.list,
  })
  const users = usersQuery.data ?? []

  const adminMut = useMutation({
    mutationFn: ({ id, isAdmin }: { id: string; isAdmin: boolean }) =>
      usersApi.setAdmin(id, isAdmin),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => usersApi.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      setDeleteTarget(null)
    },
  })

  const openDelete = (user: User) => {
    deleteMut.reset()
    setDeleteTarget(user)
  }

  const closeDelete = () => {
    deleteMut.reset()
    setDeleteTarget(null)
  }

  const toggleAdmin = (user: User) => {
    if (user.id === me?.id || adminMut.isPending) return
    adminMut.mutate({ id: user.id, isAdmin: !user.is_admin })
  }

  return (
    <div className="space-y-5">
      {adminMut.isError ? (
        <p role="alert" className="text-sm text-red-700">
          Couldn’t change admin rights. Try again.
        </p>
      ) : null}

      {usersQuery.isError ? (
        <QueryError what="users" onRetry={() => usersQuery.refetch()} />
      ) : usersQuery.isPending ? (
        <div className="text-gray-500 text-center py-12">Loading…</div>
      ) : (
        <ul className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100 overflow-x-auto">
          {users.length === 0 ? (
            <li className="py-8 text-center text-gray-500 text-sm">No users found.</li>
          ) : (
            users.map((user) => {
              const isMe = user.id === me?.id
              const noteId = `user-self-note-${user.id}`
              const selfReason = 'Your own admin role and account can’t be changed here.'
              return (
                <li
                  key={user.id}
                  className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition"
                >
                  {/* Identity */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-800 truncate">
                        {user.username}
                      </span>
                      {user.is_admin && (
                        <span className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full shrink-0">
                          <ShieldCheck size={11} aria-hidden="true" />
                          admin
                        </span>
                      )}
                      {isMe && (
                        <span className="text-xs text-gray-500 shrink-0">(you)</span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Last login:{' '}
                      {user.last_login
                        ? new Date(user.last_login).toLocaleString()
                        : 'Never'}
                    </p>
                    {isMe && (
                      <p id={noteId} className="text-xs text-gray-500 mt-0.5">
                        {selfReason}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 shrink-0 ml-4">
                    <button
                      type="button"
                      onClick={() => setBucketTarget(user)}
                      className="p-2.5 text-gray-500 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition"
                      title="Manage bucket access"
                      aria-label={`Manage bucket access for ${user.username}`}
                    >
                      <FolderKey size={18} aria-hidden="true" />
                    </button>

                    {/* Admin toggle — aria-disabled for self (prevent lockout) so it stays focusable and explains why */}
                    <button
                      type="button"
                      onClick={() => toggleAdmin(user)}
                      aria-disabled={isMe || adminMut.isPending}
                      aria-describedby={isMe ? noteId : undefined}
                      className={[
                        'p-2.5 rounded-lg transition',
                        isMe
                          ? 'opacity-40 cursor-not-allowed text-gray-500'
                          : user.is_admin
                          ? 'text-blue-600 hover:text-gray-700 hover:bg-gray-100'
                          : 'text-gray-500 hover:text-blue-600 hover:bg-blue-50',
                      ].join(' ')}
                      title={
                        isMe
                          ? selfReason
                          : user.is_admin
                          ? 'Revoke admin'
                          : 'Grant admin'
                      }
                      aria-label={
                        user.is_admin
                          ? `Revoke admin from ${user.username}`
                          : `Grant admin to ${user.username}`
                      }
                    >
                      <ShieldCheck size={18} aria-hidden="true" />
                    </button>

                    {/* Delete — aria-disabled for self, see above */}
                    <button
                      type="button"
                      onClick={() => {
                        if (!isMe) openDelete(user)
                      }}
                      aria-disabled={isMe}
                      aria-describedby={isMe ? noteId : undefined}
                      className={[
                        'p-2.5 rounded-lg transition',
                        isMe
                          ? 'opacity-40 cursor-not-allowed text-gray-500'
                          : 'text-gray-500 hover:text-red-600 hover:bg-red-50',
                      ].join(' ')}
                      title={isMe ? 'Cannot delete yourself' : 'Delete user'}
                      aria-label={`Delete ${user.username}`}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              )
            })
          )}
        </ul>
      )}

      {/* Bucket access modal */}
      {bucketTarget && (
        <BucketAccessModal
          user={bucketTarget}
          onClose={() => setBucketTarget(null)}
        />
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <ConfirmDialog
          title="Delete user"
          message={`Remove user "${deleteTarget.username}"? Their bucket access and AI chat history will be deleted. This cannot be undone.`}
          confirmLabel="Delete"
          pending={deleteMut.isPending}
          error={
            deleteMut.isError
              ? `Couldn’t delete ${deleteTarget.username}. Try again.`
              : null
          }
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          onCancel={closeDelete}
        />
      )}
    </div>
  )
}
