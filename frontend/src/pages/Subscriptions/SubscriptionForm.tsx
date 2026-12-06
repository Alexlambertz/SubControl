/**
 * Modal form for creating and editing subscriptions, including an
 * attachments panel (e.g. a signup confirmation or renewal letter) once
 * the subscription has been saved.
 */

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Paperclip, Download, Trash2, FileText, X } from 'lucide-react'
import { subscriptionsApi } from '../../api/subscriptions'
import { ownersApi } from '../../api/owners'
import { get } from '../../api/client'
import ConfirmDialog from '../../components/ConfirmDialog'
import DateField from '../../components/DateField'
import FieldUpdateReview from '../../components/FieldUpdateReview'
import FileDropZone from '../../components/FileDropZone'
import ChangeHistory from '../../components/ChangeHistory'
import Modal from '../../components/Modal'
import type { Attachment, Subscription, RecurringInterval } from '../../types'
import { INTERVAL_LABELS } from '../../types'

// Lazy-load providers/categories lists — must use authenticated client
async function fetchProviders(): Promise<{ id: number; name: string }[]> {
  const data = await get<{ id: number; name: string }[] | unknown>('/providers')
  return Array.isArray(data) ? data : []
}
async function fetchCategories(): Promise<{ id: number; name: string }[]> {
  const data = await get<{ id: number; name: string }[] | unknown>('/categories')
  return Array.isArray(data) ? data : []
}

const INPUT_CLS =
  'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-blue-500 outline-none'
const INPUT_INVALID_CLS = 'border-red-500'
const CLEAR_BTN_CLS =
  'absolute right-0 top-1/2 -translate-y-1/2 p-2.5 text-gray-500 hover:text-gray-700 transition'

const CURRENCIES: readonly string[] = [
  'EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD', 'JPY', 'SEK', 'NOK', 'DKK',
  'PLN', 'CZK', 'HUF', 'INR', 'BRL', 'MXN', 'SGD', 'HKD', 'CNY', 'ZAR',
]

const ACCEPTED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx']
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  provider_name: 'Provider',
  recurring_interval: 'Billing interval',
  recurring_date: 'Last payment date',
  end_date: 'End date',
  amount: 'Amount',
  currency: 'Currency',
  category_name: 'Category',
  owner_name: 'Owner',
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function fileProblem(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : ''
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return `${file.name} is not a supported type. Use a PDF, image, or Word document.`
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return `${file.name} is larger than 20 MB.`
  }
  return null
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback
}

interface FormValues {
  name: string
  providerName: string
  interval: RecurringInterval
  recurringDate: string
  endDate: string
  amount: string
  currency: string
  categoryName: string
  ownerName: string
}

type FieldErrors = Partial<Record<keyof FormValues, string>>

function toFormValues(s: Subscription | undefined): FormValues {
  return {
    name: s?.name ?? '',
    providerName: s?.provider_name ?? '',
    interval: s?.recurring_interval ?? 'monthly',
    recurringDate: s?.recurring_date ?? '',
    endDate: s?.end_date ?? '',
    amount: String(s?.amount ?? ''),
    currency: s?.currency ?? 'EUR',
    categoryName: s?.category_name ?? '',
    ownerName: s?.owner_name ?? '',
  }
}

/** Form values for the suggested fields that were applied, taken from the server copy. */
function pickFormValues(s: Subscription, selected: Record<string, unknown>): Partial<FormValues> {
  const all = toFormValues(s)
  const patch: Partial<FormValues> = {}
  if ('name' in selected) patch.name = all.name
  if ('provider_name' in selected) patch.providerName = all.providerName
  if ('recurring_interval' in selected) patch.interval = all.interval
  if ('recurring_date' in selected) patch.recurringDate = all.recurringDate
  if ('end_date' in selected) patch.endDate = all.endDate
  if ('amount' in selected) patch.amount = all.amount
  if ('currency' in selected) patch.currency = all.currency
  if ('category_name' in selected) patch.categoryName = all.categoryName
  if ('owner_name' in selected) patch.ownerName = all.ownerName
  return patch
}

function validate(v: FormValues, dates: { recurringDate: boolean; endDate: boolean }): FieldErrors {
  const errors: FieldErrors = {}
  if (!v.name.trim()) errors.name = 'Enter a name.'
  if (!v.providerName.trim()) errors.providerName = 'Enter a provider.'
  const amount = v.amount.trim()
  if (amount === '' || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
    errors.amount = 'Enter an amount of 0 or more.'
  }
  if (!/^[A-Z]{3}$/.test(v.currency)) errors.currency = 'Choose a currency.'
  if (!dates.recurringDate) errors.recurringDate = 'Enter a valid date.'
  if (!dates.endDate) errors.endDate = 'Enter a valid date.'
  return errors
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1 text-xs text-red-700">
      {message}
    </p>
  )
}

interface Props {
  bucketId: string
  subscription?: Subscription
  onClose: () => void
  onSaved: () => void
}

export default function SubscriptionForm({
  bucketId,
  subscription,
  onClose,
  onSaved,
}: Props) {
  const isEdit = !!subscription
  const qc = useQueryClient()
  const uid = useId()
  const formRef = useRef<HTMLFormElement>(null)

  const [values, setValues] = useState<FormValues>(() => toFormValues(subscription))
  // Values as last saved; the unsaved-changes guard compares against these.
  const [saved, setSaved] = useState<FormValues>(() => toFormValues(subscription))
  const [attempted, setAttempted] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const [recurringValid, setRecurringValid] = useState(true)
  const [endValid, setEndValid] = useState(true)

  // Attachments — only manageable once the subscription exists (edit mode);
  // a brand-new subscription is saved (and the modal closes) before it has
  // an id to attach files to.
  const [attachments, setAttachments] = useState<Attachment[]>(
    subscription?.attachments ?? [],
  )
  const subId = subscription?.id ?? null
  const [uploading, setUploading] = useState(false)
  const [attachError, setAttachError] = useState('')
  const [suggestedUpdates, setSuggestedUpdates] = useState<Record<string, string | number | null> | null>(null)
  // Field values at upload time; a suggestion is skipped if the user edited that field since.
  const [suggestionBase, setSuggestionBase] = useState<Record<string, unknown>>({})
  const [suggestionNotice, setSuggestionNotice] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Attachment | null>(null)

  const { data: providers = [] } = useQuery({
    queryKey: ['providers'],
    queryFn: fetchProviders,
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const { data: owners = [] } = useQuery({
    queryKey: ['owners', bucketId],
    queryFn: () => ownersApi.list(bucketId),
  })

  const patch = (p: Partial<FormValues>) => setValues((prev) => ({ ...prev, ...p }))

  const fieldValues: Record<string, unknown> = {
    name: values.name,
    provider_name: values.providerName,
    recurring_interval: values.interval,
    recurring_date: values.recurringDate,
    end_date: values.endDate,
    amount: values.amount,
    currency: values.currency,
    category_name: values.categoryName,
    owner_name: values.ownerName,
  }

  const validation = validate(values, { recurringDate: recurringValid, endDate: endValid })
  const errors: FieldErrors = attempted ? validation : {}
  const isDirty = (Object.keys(saved) as (keyof FormValues)[]).some((k) => values[k] !== saved[k])

  const id = {
    name: `${uid}-name`,
    provider: `${uid}-provider`,
    interval: `${uid}-interval`,
    recurringDate: `${uid}-recurring-date`,
    endDate: `${uid}-end-date`,
    amount: `${uid}-amount`,
    currency: `${uid}-currency`,
    category: `${uid}-category`,
    owner: `${uid}-owner`,
  }

  useEffect(() => {
    if (focusTick === 0) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [focusTick])

  const saveMut = useMutation({
    mutationFn: () => {
      const data = {
        name: values.name,
        provider_name: values.providerName,
        recurring_interval: values.interval,
        // Explicit null (not undefined) so a cleared field is actually
        // cleared on update — omitting the key would be indistinguishable
        // from "leave this field alone" server-side.
        recurring_date: values.recurringDate || null,
        end_date: values.endDate || null,
        amount: Number(values.amount),
        currency: values.currency,
        category_name: values.categoryName || null,
        owner_name: values.ownerName || null,
      }
      return isEdit
        ? subscriptionsApi.update(bucketId, subscription!.id, data)
        : subscriptionsApi.create(bucketId, data)
    },
    onSuccess: onSaved,
  })

  const deleteMut = useMutation({
    mutationFn: (attachmentId: string) => {
      if (!subId) throw new Error('Save the subscription first.')
      return subscriptionsApi.deleteAttachment(bucketId, subId, attachmentId)
    },
    onSuccess: (_data, attachmentId) => {
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
      setDeleteTarget(null)
      qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
    },
  })

  const handleFiles = async (incoming: File[]) => {
    if (!subId || incoming.length === 0) return
    setSuggestionNotice('')
    const problems: string[] = []
    const files: File[] = []
    for (const file of incoming) {
      const problem = fileProblem(file)
      if (problem) problems.push(problem)
      else files.push(file)
    }
    setAttachError(problems.join(' '))
    if (files.length === 0) return

    const base = fieldValues
    setUploading(true)
    try {
      for (const file of files) {
        const result = await subscriptionsApi.uploadAttachment(bucketId, subId, file)
        setAttachments((prev) => [...prev, result.attachment])
        // Last upload's suggestions win if multiple files are dropped at once.
        if (Object.keys(result.suggested_updates).length > 0) {
          setSuggestedUpdates(result.suggested_updates)
          setSuggestionBase(base)
        } else {
          setSuggestedUpdates(null)
        }
      }
      qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
    } catch (e) {
      setAttachError(`Upload failed: ${errorMessage(e, 'please try again.')}`)
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = async (a: Attachment) => {
    if (!subId) return
    setAttachError('')
    try {
      await subscriptionsApi.downloadAttachment(bucketId, subId, a.id, a.filename)
    } catch (e) {
      setAttachError(`Could not download ${a.filename}: ${errorMessage(e, 'please try again.')}`)
    }
  }

  const handleApplyUpdates = async (selected: Record<string, string | number | null>) => {
    if (!subId) return
    const conflicts = Object.keys(selected).filter((f) => fieldValues[f] !== suggestionBase[f])
    const toApply = Object.fromEntries(
      Object.entries(selected).filter(([f]) => !conflicts.includes(f)),
    )
    const notice = conflicts.length
      ? `Kept your edits to ${conflicts.map((f) => FIELD_LABELS[f] ?? f).join(', ')}.`
      : ''

    if (Object.keys(toApply).length === 0) {
      setSuggestedUpdates(null)
      setSuggestionNotice(notice)
      return
    }

    const updated = await subscriptionsApi.update(bucketId, subId, toApply)
    const applied = pickFormValues(updated, toApply)
    setValues((prev) => ({ ...prev, ...applied }))
    setSaved((prev) => ({ ...prev, ...applied }))
    setSuggestedUpdates(null)
    setSuggestionNotice(notice)
    qc.invalidateQueries({ queryKey: ['subscriptions', bucketId] })
  }

  const cancel = () => {
    if (saveMut.isPending) return
    if (isDirty && !window.confirm('Discard your unsaved changes?')) return
    onClose()
  }

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saveMut.isPending) return
    setAttempted(true)
    if (Object.keys(validation).length > 0) {
      setFocusTick((t) => t + 1)
      return
    }
    saveMut.mutate()
  }

  const currencyOptions = CURRENCIES.includes(values.currency)
    ? CURRENCIES
    : [values.currency, ...CURRENCIES]

  return (
    <Modal
      title={isEdit ? 'Edit subscription' : 'Add subscription'}
      onClose={onClose}
      dirty={isDirty}
      busy={saveMut.isPending || deleteTarget !== null}
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col">
        <div className="px-6 pb-6 space-y-6">
          <fieldset className="space-y-4 min-w-0">
            <legend className="text-sm font-semibold text-gray-900 mb-3">Service</legend>

            <div>
              <label htmlFor={id.name} className="block text-sm font-medium text-gray-700 mb-1">
                Name <span aria-hidden="true">*</span>
              </label>
              <input
                id={id.name}
                data-autofocus
                value={values.name}
                onChange={(e) => patch({ name: e.target.value })}
                aria-required="true"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? `${id.name}-error` : undefined}
                className={`${INPUT_CLS} ${errors.name ? INPUT_INVALID_CLS : ''}`}
                placeholder="e.g. Netflix Premium"
              />
              <FieldError id={`${id.name}-error`} message={errors.name} />
            </div>

            <div>
              <label htmlFor={id.provider} className="block text-sm font-medium text-gray-700 mb-1">
                Provider <span aria-hidden="true">*</span>
              </label>
              <input
                id={id.provider}
                list={`${uid}-providers`}
                value={values.providerName}
                onChange={(e) => patch({ providerName: e.target.value })}
                aria-required="true"
                aria-invalid={errors.providerName ? true : undefined}
                aria-describedby={errors.providerName ? `${id.provider}-error` : undefined}
                className={`${INPUT_CLS} ${errors.providerName ? INPUT_INVALID_CLS : ''}`}
                placeholder="e.g. Netflix"
              />
              <datalist id={`${uid}-providers`}>
                {providers.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
              <FieldError id={`${id.provider}-error`} message={errors.providerName} />
            </div>

            <div>
              <label htmlFor={id.category} className="block text-sm font-medium text-gray-700 mb-1">
                Category
              </label>
              <div className="relative">
                <input
                  id={id.category}
                  list={`${uid}-categories`}
                  value={values.categoryName}
                  onChange={(e) => patch({ categoryName: e.target.value })}
                  className={`${INPUT_CLS} pr-10`}
                  placeholder="e.g. Streaming"
                />
                {values.categoryName && (
                  <button
                    type="button"
                    onClick={() => patch({ categoryName: '' })}
                    aria-label="Clear category"
                    className={CLEAR_BTN_CLS}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <datalist id={`${uid}-categories`}>
                {categories.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor={id.owner} className="block text-sm font-medium text-gray-700 mb-1">
                Owner
              </label>
              <div className="relative">
                <input
                  id={id.owner}
                  list={`${uid}-owners`}
                  value={values.ownerName}
                  onChange={(e) => patch({ ownerName: e.target.value })}
                  className={`${INPUT_CLS} pr-10`}
                  placeholder="e.g. Alex"
                />
                {values.ownerName && (
                  <button
                    type="button"
                    onClick={() => patch({ ownerName: '' })}
                    aria-label="Clear owner"
                    className={CLEAR_BTN_CLS}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <datalist id={`${uid}-owners`}>
                {owners.map((o) => (
                  <option key={o.id} value={o.name} />
                ))}
              </datalist>
            </div>
          </fieldset>

          <fieldset className="space-y-4 min-w-0">
            <legend className="text-sm font-semibold text-gray-900 mb-3">Billing</legend>

            <div>
              <label htmlFor={id.interval} className="block text-sm font-medium text-gray-700 mb-1">
                Billing interval <span aria-hidden="true">*</span>
              </label>
              <select
                id={id.interval}
                value={values.interval}
                onChange={(e) => patch({ interval: e.target.value as RecurringInterval })}
                aria-required="true"
                className={INPUT_CLS}
              >
                {(Object.entries(INTERVAL_LABELS) as [RecurringInterval, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DateField
                id={id.recurringDate}
                label="Last payment date"
                hint="Most recent charge. The next one is calculated from it."
                value={values.recurringDate}
                onChange={(v) => patch({ recurringDate: v })}
                onValidityChange={setRecurringValid}
              />
              <DateField
                id={id.endDate}
                label={
                  <>
                    End date{' '}
                    <span className="text-gray-500 font-normal">(optional)</span>
                  </>
                }
                value={values.endDate}
                onChange={(v) => patch({ endDate: v })}
                onValidityChange={setEndValid}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={id.amount} className="block text-sm font-medium text-gray-700 mb-1">
                  Amount <span aria-hidden="true">*</span>
                </label>
                <input
                  id={id.amount}
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  value={values.amount}
                  onChange={(e) => patch({ amount: e.target.value })}
                  aria-required="true"
                  aria-invalid={errors.amount ? true : undefined}
                  aria-describedby={errors.amount ? `${id.amount}-error` : undefined}
                  className={`${INPUT_CLS} ${errors.amount ? INPUT_INVALID_CLS : ''}`}
                  placeholder="9.99"
                />
                <FieldError id={`${id.amount}-error`} message={errors.amount} />
              </div>
              <div>
                <label htmlFor={id.currency} className="block text-sm font-medium text-gray-700 mb-1">
                  Currency
                </label>
                <select
                  id={id.currency}
                  value={values.currency}
                  onChange={(e) => patch({ currency: e.target.value })}
                  aria-invalid={errors.currency ? true : undefined}
                  aria-describedby={errors.currency ? `${id.currency}-error` : undefined}
                  className={`${INPUT_CLS} ${errors.currency ? INPUT_INVALID_CLS : ''}`}
                >
                  {currencyOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <FieldError id={`${id.currency}-error`} message={errors.currency} />
              </div>
            </div>
          </fieldset>
        </div>

        {/* ── Attachments ─────────────────────────────────────────────────── */}
        <section
          aria-labelledby={`${uid}-documents`}
          className="px-6 pb-6 pt-5 border-t border-gray-100 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Paperclip size={15} className="text-gray-500" aria-hidden="true" />
            <h3 id={`${uid}-documents`} className="text-sm font-semibold text-gray-700">
              Documents
            </h3>
          </div>

          {!subId ? (
            <p className="text-xs text-gray-500">
              Save the subscription first, then edit it again to attach documents.
            </p>
          ) : (
            <div className="space-y-3">
              {attachments.length > 0 && (
                <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg overflow-hidden">
                  {attachments.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <FileText size={15} className="text-gray-500 shrink-0" aria-hidden="true" />
                      <span className="flex-1 min-w-0 truncate text-gray-700">{a.filename}</span>
                      <span className="text-xs text-gray-500 shrink-0">{formatSize(a.size_bytes)}</span>
                      <button
                        type="button"
                        onClick={() => handleDownload(a)}
                        aria-label={`Download ${a.filename}`}
                        title="Download"
                        className="p-2 text-gray-500 hover:text-blue-600 rounded transition shrink-0"
                      >
                        <Download size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(a)}
                        aria-label={`Delete ${a.filename}`}
                        title="Delete"
                        className="p-2 text-gray-500 hover:text-red-700 rounded transition shrink-0"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <FileDropZone
                onFiles={handleFiles}
                accept={ACCEPTED_EXTENSIONS.join(',')}
                multiple
                disabled={uploading}
                ariaLabel="Attach documents"
                label="Drop files here, or click to choose"
                hint="PDF, image, or Word document · max 20 MB"
                className="py-5"
              />

              {uploading && (
                <p role="status" className="text-xs text-gray-600">Uploading…</p>
              )}
              {attachError && (
                <p role="alert" className="text-xs text-red-700">{attachError}</p>
              )}
              {suggestionNotice && (
                <p role="status" className="text-xs text-gray-600">{suggestionNotice}</p>
              )}

              {suggestedUpdates && (
                <FieldUpdateReview
                  updates={suggestedUpdates}
                  currentValues={fieldValues}
                  fieldLabels={FIELD_LABELS}
                  onApply={handleApplyUpdates}
                  onDismiss={() => setSuggestedUpdates(null)}
                />
              )}
            </div>
          )}

          {deleteTarget && (
            <ConfirmDialog
              title="Delete document?"
              message={`Delete ${deleteTarget.filename}? This cannot be undone.`}
              confirmLabel="Delete"
              pending={deleteMut.isPending}
              error={deleteMut.isError ? errorMessage(deleteMut.error, 'Delete failed.') : null}
              onConfirm={() => deleteMut.mutate(deleteTarget.id)}
              onCancel={() => {
                deleteMut.reset()
                setDeleteTarget(null)
              }}
            />
          )}
        </section>

        {/* ── Change history ──────────────────────────────────────────────── */}
        {isEdit && subId && (
          <div className="px-6 pb-6">
            <ChangeHistory
              queryKey={['subscription-history', bucketId, subId]}
              queryFn={() => subscriptionsApi.getHistory(bucketId, subId)}
              fieldLabels={FIELD_LABELS}
            />
          </div>
        )}

        <div className="sticky bottom-0 z-10 bg-white border-t border-gray-100 px-6 py-3 space-y-2">
          {saveMut.isError && (
            <p role="alert" className="text-sm text-red-700">
              {errorMessage(saveMut.error, 'Could not save the subscription.')}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={cancel}
              disabled={saveMut.isPending}
              className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending}
              className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saveMut.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}
