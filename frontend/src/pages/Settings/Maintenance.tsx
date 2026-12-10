/** Maintenance: re-fetch provider logos for every subscription in one bucket. */

import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { bucketsApi } from '../../api/buckets'
import { subscriptionsApi } from '../../api/subscriptions'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Field from '../../components/Field'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import Skeleton from '../../components/Skeleton'

export default function Maintenance() {
  const { data: buckets = [], isPending, isError, refetch } = useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })

  // Falls back to the first bucket until the user picks one.
  const [chosenBucketId, setChosenBucketId] = useState('')
  const logoBucketId = chosenBucketId || buckets[0]?.id || ''
  const selectId = useId()
  const [logoMsg, setLogoMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const msgTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(msgTimer.current), [])

  const logoMut = useMutation({
    mutationFn: () => subscriptionsApi.refreshLogos(logoBucketId),
    onSuccess: (data) => {
      clearTimeout(msgTimer.current)
      setLogoMsg({
        type: 'ok',
        text: `Logo refresh started for ${data.subscriptions} subscription${data.subscriptions !== 1 ? 's' : ''}.`,
      })
      msgTimer.current = setTimeout(() => setLogoMsg(null), 4000)
    },
    onError: () => {
      clearTimeout(msgTimer.current)
      setLogoMsg({ type: 'err', text: 'Couldn’t start the logo refresh. Try again.' })
    },
  })

  if (isPending) {
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading buckets…</span>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-40" />
      </div>
    )
  }
  if (isError) {
    return <QueryError what="your buckets" onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-4">
      <p className="text-body text-ink-soft">
        Re-fetch company logos for all subscriptions in a bucket. Logos are also refreshed automatically when
        importing from CSV.
      </p>

      <Card className="space-y-5">
        {buckets.length === 0 ? (
          <p className="text-body text-ink-soft">
            There are no buckets yet.{' '}
            <Link to="/settings/buckets" className="font-bold text-action-text underline">
              Create a bucket first
            </Link>
            .
          </p>
        ) : (
          <Field
            as="select"
            id={selectId}
            label="Bucket"
            value={logoBucketId}
            onChange={(e) => setChosenBucketId(e.target.value)}
          >
            {buckets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Field>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            onClick={() => logoMut.mutate()}
            loading={logoMut.isPending}
            disabled={!logoBucketId}
          >
            {logoMut.isPending ? 'Starting…' : 'Regenerate logos'}
          </Button>
        </div>

        {logoMsg &&
          (logoMsg.type === 'ok' ? (
            <Notice variant="success">{logoMsg.text}</Notice>
          ) : (
            <Notice variant="danger">{logoMsg.text}</Notice>
          ))}
      </Card>
    </div>
  )
}
