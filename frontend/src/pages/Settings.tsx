/**
 * Settings page — tabbed layout matching the Import Hub structure.
 *
 * Tabs:
 *  - AI Chat    — configure API endpoint, model, and key
 *  - Maintenance — logo regeneration per bucket
 */

import { useState, useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Save, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { settingsApi } from '../api/settings'
import { bucketsApi } from '../api/buckets'
import { subscriptionsApi } from '../api/subscriptions'
import SegmentedControl from '../components/SegmentedControl'
import QueryError from '../components/QueryError'

// ---------------------------------------------------------------------------
// Tab definition
// ---------------------------------------------------------------------------

type TabId = 'ai' | 'maintenance'

const TAB_OPTIONS: { value: TabId; label: string }[] = [
  { value: 'ai', label: 'AI Chat' },
  { value: 'maintenance', label: 'Maintenance' },
]

const FLASH_MS = 2000

// ---------------------------------------------------------------------------
// AI Chat settings panel
// ---------------------------------------------------------------------------

type AiKey = 'ai_api_url' | 'ai_model' | 'ai_api_key'

function AiSettingsPanel() {
  const qc = useQueryClient()
  const fieldId = useId()

  const {
    data: settings,
    isPending,
    isError,
    refetch,
  } = useQuery({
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
    return <p role="status" className="text-sm text-gray-500">Loading settings…</p>
  }
  if (isError || !seeded) {
    return <QueryError what="your AI settings" onRetry={() => refetch()} />
  }

  const INPUT = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none'
  const urlId = `${fieldId}-url`
  const modelId = `${fieldId}-model`
  const keyId = `${fieldId}-key`

  return (
    <div className="max-w-lg space-y-6">
      <p className="text-sm text-gray-500">
        Configure the AI Chat backend. These values override any environment
        variables set on the server.
      </p>

      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!saveMut.isPending) saveMut.mutate()
          }}
        >
          <div>
            <label htmlFor={urlId} className="block text-sm font-medium text-gray-700 mb-1">
              API endpoint URL
            </label>
            <input
              id={urlId}
              value={values.ai_api_url}
              onChange={(e) => setValues((v) => ({ ...v, ai_api_url: e.target.value }))}
              className={INPUT}
              placeholder="https://api.openai.com/v1"
            />
          </div>

          <div>
            <label htmlFor={modelId} className="block text-sm font-medium text-gray-700 mb-1">
              Model
            </label>
            <input
              id={modelId}
              value={values.ai_model}
              onChange={(e) => setValues((v) => ({ ...v, ai_model: e.target.value }))}
              className={INPUT}
              placeholder="gpt-4o"
            />
          </div>

          <div>
            <label htmlFor={keyId} className="block text-sm font-medium text-gray-700 mb-1">
              API key
            </label>
            <div className="relative">
              <input
                id={keyId}
                type={showKey ? 'text' : 'password'}
                value={values.ai_api_key}
                onChange={(e) => setValues((v) => ({ ...v, ai_api_key: e.target.value }))}
                className={`${INPUT} pr-12`}
                placeholder={hasKey ? 'A key is saved — type a new one to replace it' : 'sk-…'}
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-2.5 text-gray-500 hover:text-gray-700 rounded-lg"
              >
                {showKey ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <Save size={15} aria-hidden="true" />
              {saveMut.isPending ? 'Saving…' : 'Save settings'}
            </button>
            {saved && !saveMut.isError && (
              <span role="status" className="text-sm text-green-700">✓ Saved</span>
            )}
          </div>
          {saveMut.isError && (
            <p role="alert" className="text-sm text-red-600">{saveMut.error.message}</p>
          )}
        </form>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Maintenance panel
// ---------------------------------------------------------------------------

function MaintenancePanel() {
  const selectId = useId()
  const {
    data: buckets = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })

  // Falls back to the first bucket until the user picks one.
  const [chosenBucketId, setLogoBucketId] = useState('')
  const logoBucketId = chosenBucketId || buckets[0]?.id || ''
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
    return <p role="status" className="text-sm text-gray-500">Loading buckets…</p>
  }
  if (isError) {
    return <QueryError what="your buckets" onRetry={() => refetch()} />
  }

  return (
    <div className="max-w-lg space-y-6">
      <p className="text-sm text-gray-500">
        Re-fetch provider logos for all subscriptions in a bucket. Logos are
        also refreshed automatically when importing from CSV.
      </p>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
        <div>
          <label htmlFor={selectId} className="block text-sm font-medium text-gray-700 mb-1">
            Bucket
          </label>
          <select
            id={selectId}
            value={logoBucketId}
            onChange={(e) => setLogoBucketId(e.target.value)}
            disabled={buckets.length === 0}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-gray-50 disabled:text-gray-500"
          >
            {buckets.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
          {buckets.length === 0 && (
            <p className="mt-2 text-sm text-gray-500">
              There are no buckets yet. <Link to="/buckets" className="text-blue-700 font-medium underline">Create a bucket first</Link>.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => logoMut.mutate()}
            disabled={logoMut.isPending || !logoBucketId}
            className="flex items-center gap-2 bg-blue-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
          >
            <RefreshCw size={15} className={logoMut.isPending ? 'animate-spin' : ''} aria-hidden="true" />
            {logoMut.isPending ? 'Starting…' : 'Regenerate logos'}
          </button>
          {logoMsg && (
            logoMsg.type === 'ok' ? (
              <span role="status" className="text-sm text-green-700">✓ {logoMsg.text}</span>
            ) : (
              <span role="alert" className="text-sm text-red-600">✗ {logoMsg.text}</span>
            )
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function Settings() {
  const [activeTab, setActiveTab] = useState<TabId>('ai')

  return (
    <div className="space-y-6">
      <SegmentedControl
        label="Settings sections"
        value={activeTab}
        options={TAB_OPTIONS}
        onChange={setActiveTab}
      />

      {activeTab === 'ai' && <AiSettingsPanel />}
      {activeTab === 'maintenance' && <MaintenancePanel />}
    </div>
  )
}
