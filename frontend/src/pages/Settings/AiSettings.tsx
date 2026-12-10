/** AI settings: endpoint, model and API key. One atomic save (PUT /api/settings). */

import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { settingsApi } from '../../api/settings'
import Button from '../../components/Button'
import Card from '../../components/Card'
import Field from '../../components/Field'
import Notice from '../../components/Notice'
import QueryError from '../../components/QueryError'
import Skeleton from '../../components/Skeleton'

type AiKey = 'ai_api_url' | 'ai_model' | 'ai_api_key'

const FLASH_MS = 2000

export default function AiSettings() {
  const qc = useQueryClient()
  const keyId = useId()

  const { data: settings, isPending, isError, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.list,
  })

  const [values, setValues] = useState<Record<AiKey, string>>({
    ai_api_url: '',
    ai_model: '',
    ai_api_key: '',
  })
  const [showKey, setShowKey] = useState(false)
  const hasKey = !!settings?.find((x) => x.key === 'ai_api_key')?.value
  const [saved, setSaved] = useState(false)
  // Seeded once from the first successful load, so background refetches never
  // overwrite what the user is typing.
  const [seeded, setSeeded] = useState(false)
  const savedTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  if (!seeded && settings) {
    const get = (key: string) => settings.find((s) => s.key === key)?.value ?? ''
    setValues({
      ai_api_url: get('ai_api_url'),
      ai_model: get('ai_model'),
      // The server never returns the stored key; blank means "keep the saved one".
      ai_api_key: '',
    })
    setSeeded(true)
  }

  useEffect(() => () => clearTimeout(savedTimer.current), [])

  const saveMut = useMutation({
    mutationFn: async () => {
      const payload: Record<string, string> = {
        ai_api_url: values.ai_api_url,
        ai_model: values.ai_model,
      }
      if (values.ai_api_key) payload.ai_api_key = values.ai_api_key
      try {
        await settingsApi.updateMany(payload)
      } catch {
        throw new Error('Couldn’t save your AI settings. Nothing was changed. Try again.')
      }
    },
    onSuccess: () => {
      clearTimeout(savedTimer.current)
      setSaved(true)
      savedTimer.current = setTimeout(() => setSaved(false), FLASH_MS)
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['settings'] })
    },
  })

  if (isPending) {
    return (
      <div role="status" className="space-y-4">
        <span className="sr-only">Loading AI settings…</span>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }
  if (isError || !seeded) {
    return <QueryError what="your AI settings" onRetry={() => refetch()} />
  }

  return (
    <div className="space-y-4">
      <p className="text-body text-ink-soft">
        Configure the AI Chat backend. These values override any environment variables set on the server.
      </p>

      <Card>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!saveMut.isPending) saveMut.mutate()
          }}
        >
          <Field
            label="API endpoint URL"
            value={values.ai_api_url}
            onChange={(e) => setValues((v) => ({ ...v, ai_api_url: e.target.value }))}
            placeholder="https://api.openai.com/v1"
          />

          <Field
            label="Model"
            value={values.ai_model}
            onChange={(e) => setValues((v) => ({ ...v, ai_model: e.target.value }))}
            placeholder="gpt-4o"
          />

          <div>
            <Field
              id={keyId}
              label="API key"
              type={showKey ? 'text' : 'password'}
              value={values.ai_api_key}
              onChange={(e) => setValues((v) => ({ ...v, ai_api_key: e.target.value }))}
              autoComplete="off"
              helper={hasKey ? 'A key is saved. Leave this blank to keep it, or type a new one to replace it.' : 'No key saved yet.'}
            />
            <Button
              variant="ghost"
              size="sm"
              className="mt-1"
              aria-controls={keyId}
              aria-pressed={showKey}
              onClick={() => setShowKey((s) => !s)}
            >
              {showKey ? 'Hide key' : 'Show key'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" loading={saveMut.isPending}>
              {saveMut.isPending ? 'Saving…' : 'Save settings'}
            </Button>
          </div>

          {saved && !saveMut.isError && <Notice variant="success">Saved.</Notice>}
          {saveMut.isError && <Notice variant="danger">{saveMut.error.message}</Notice>}
        </form>
      </Card>
    </div>
  )
}
