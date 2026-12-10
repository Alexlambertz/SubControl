/**
 * Users (admin only): admin toggle, bucket access sheet, delete with confirm.
 * Your own row keeps its controls visible but disabled, with the reason shown.
 */

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderKey, ShieldCheck, Trash2 } from 'lucide-react'
import { usersApi } from '../../api/users'
import { bucketsApi } from '../../api/buckets'
import { useAuth } from '../../auth/AuthContext'
import Button from '../../components/Button'
import ConfirmDialog from '../../components/ConfirmDialog'
import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import IconButton from '../../components/IconButton'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import Sheet from '../../components/Sheet'
import Skeleton from '../../components/Skeleton'
import type { Bucket, User } from '../../types'

// ---------------------------------------------------------------------------
// Bucket access sheet
// ---------------------------------------------------------------------------

function BucketAccessSheet({ user, onClose }: { user: User; onClose: () => void }) {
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
    <Sheet
      title={`Bucket access for ${user.username}`}
      description="Tick the buckets this user can see."
      onClose={onClose}
      busy={toggleMut.isPending}
      widthClass="md:max-w-sm"
    >
      <div className="space-y-4">
        {loadFailed ? (
          <QueryError
            what="bucket access"
            onRetry={() => {
              bucketsQuery.refetch()
              assignedQuery.refetch()
            }}
          />
        ) : bucketsQuery.isPending || assignedQuery.isPending ? (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading bucket access…</span>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : allBuckets.length === 0 ? (
          <p className="py-4 text-center text-body text-ink-soft">No buckets exist yet.</p>
        ) : (
          <>
            {toggleMut.isError ? (
              <Notice variant="danger">Couldn’t update bucket access. Try again.</Notice>
            ) : null}
            <ul className="divide-y divide-hairline overflow-hidden rounded-field border-[1.5px] border-hairline">
              {allBuckets.map((bucket) => {
                const assigned = assignedIds.includes(bucket.id)
                return (
                  <li key={bucket.id}>
                    <label className="flex min-h-12 cursor-pointer select-none items-center gap-3 px-4 py-2.5 transition-colors hover:bg-ground-deep">
                      <input
                        type="checkbox"
                        checked={assigned}
                        disabled={toggleMut.isPending}
                        onChange={() => toggleMut.mutate({ bucketId: bucket.id, assign: !assigned })}
                        className="size-5 cursor-pointer accent-action disabled:cursor-not-allowed disabled:opacity-60"
                      />
                      <span className="text-body font-bold text-ink">{bucket.name}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      <Button variant="secondary" fullWidth onClick={onClose} disabled={toggleMut.isPending}>
        Done
      </Button>
    </Sheet>
  )
}

// ---------------------------------------------------------------------------
// Users list
// ---------------------------------------------------------------------------

export default function UsersSettings() {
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
    mutationFn: ({ id, isAdmin }: { id: string; isAdmin: boolean }) => usersApi.setAdmin(id, isAdmin),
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
    <div className="space-y-4">
      {adminMut.isError ? <Notice variant="danger">Couldn’t change admin rights. Try again.</Notice> : null}

      {usersQuery.isError ? (
        <QueryError what="users" onRetry={() => usersQuery.refetch()} />
      ) : usersQuery.isPending ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">Loading users…</span>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : users.length === 0 ? (
        <EmptyState>No users yet. People show up here after they sign in for the first time.</EmptyState>
      ) : (
        <ul className="divide-y divide-hairline overflow-hidden rounded-card bg-surface shadow-card">
          {users.map((user) => {
            const isMe = user.id === me?.id
            const noteId = `user-self-note-${user.id}`
            const selfReason = 'Your own admin role and account can’t be changed here.'
            return (
              <li key={user.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-body font-bold text-ink">{user.username}</span>
                    {user.is_admin && (
                      <span className="rounded-full bg-ground-deep px-2.5 py-0.5 text-caption font-bold text-ink-soft">
                        Admin
                      </span>
                    )}
                    {isMe && <span className="text-caption text-ink-soft">(you)</span>}
                  </div>
                  <p className="text-caption text-ink-soft">
                    Last login: {user.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}
                  </p>
                  {isMe && (
                    <p id={noteId} className="text-caption text-ink-soft">
                      {selfReason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center">
                  <IconButton
                    onClick={() => setBucketTarget(user)}
                    title="Manage bucket access"
                    aria-label={`Manage bucket access for ${user.username}`}
                  >
                    <Icon icon={FolderKey} />
                  </IconButton>

                  {/* aria-disabled for self (prevents lockout) so it stays focusable and explains why */}
                  <IconButton
                    onClick={() => toggleAdmin(user)}
                    aria-disabled={isMe || adminMut.isPending}
                    aria-describedby={isMe ? noteId : undefined}
                    className={isMe ? 'cursor-not-allowed opacity-40' : undefined}
                    title={isMe ? selfReason : user.is_admin ? 'Revoke admin' : 'Grant admin'}
                    aria-label={
                      user.is_admin ? `Revoke admin from ${user.username}` : `Grant admin to ${user.username}`
                    }
                  >
                    <Icon icon={ShieldCheck} className={user.is_admin ? 'text-ink' : undefined} />
                  </IconButton>

                  <IconButton
                    onClick={() => {
                      if (!isMe) openDelete(user)
                    }}
                    aria-disabled={isMe}
                    aria-describedby={isMe ? noteId : undefined}
                    className={isMe ? 'cursor-not-allowed opacity-40' : 'hover:text-danger'}
                    title={isMe ? 'Cannot delete yourself' : 'Delete user'}
                    aria-label={`Delete ${user.username}`}
                  >
                    <Icon icon={Trash2} />
                  </IconButton>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {bucketTarget && <BucketAccessSheet user={bucketTarget} onClose={() => setBucketTarget(null)} />}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete user"
          message={`Remove user "${deleteTarget.username}"? Their bucket access and AI chat history will be deleted. This cannot be undone.`}
          confirmLabel="Delete"
          pending={deleteMut.isPending}
          error={deleteMut.isError ? `Couldn’t delete ${deleteTarget.username}. Try again.` : null}
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          onCancel={closeDelete}
        />
      )}
    </div>
  )
}
