/**
 * The one form for subscriptions and insurances, inside its sheet.
 * Existing contracts also get their documents (with AI-suggested changes) and history.
 */

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Download, FileText, Trash2, X } from 'lucide-react'
import clsx from 'clsx'
import { subscriptionsApi } from '../api/subscriptions'
import { insurancesApi } from '../api/insurances'
import { ownersApi } from '../api/owners'
import { get } from '../api/client'
import { useBucketScope } from '../state/bucketScope'
import { nextDueDate, todayIso } from '../pages/Contracts/dueDate'
import { INTERVAL_LABELS } from '../types'
import type { Attachment, Insurance, RecurringInterval, Subscription } from '../types'
import Button from './Button'
import ChangeHistory from './ChangeHistory'
import ConfirmDialog from './ConfirmDialog'
import DateField from './DateField'
import Field from './Field'
import FieldUpdateReview from './FieldUpdateReview'
import FileDropZone from './FileDropZone'
import Icon from './Icon'
import IconButton from './IconButton'
import Notice from './Notice'
import SegmentedControl from './SegmentedControl'
import Sheet from './Sheet'
import { useToast } from './Toast'

export type ContractKind = 'subscription' | 'insurance'

interface Props {
  bucketId: string
  kind: ContractKind
  contract?: Subscription | Insurance
  onClose: () => void
  onSaved: () => void
}

const CURRENCIES: readonly string[] = [
  'EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'NZD', 'JPY', 'SEK', 'NOK', 'DKK',
  'PLN', 'CZK', 'HUF', 'INR', 'BRL', 'MXN', 'SGD', 'HKD', 'CNY', 'ZAR',
]

const ACCEPTED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx']
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

const KIND_OPTIONS: { value: ContractKind; label: string }[] = [
  { value: 'subscription', label: 'Subscription' },
  { value: 'insurance', label: 'Insurance' },
]

const DEFAULT_INTERVAL: Record<ContractKind, RecurringInterval> = {
  subscription: 'monthly',
  insurance: 'yearly',
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  provider_name: 'Company',
  insurer: 'Company',
  policy_number: 'Policy number',
  recurring_interval: 'How often',
  recurring_date: 'Last payment',
  end_date: 'Ends',
  amount: 'Amount',
  currency: 'Currency',
  category_name: 'Category',
  owner_name: 'Owner',
  notes: 'Notes',
}

/** Every query that can show a contract, a count or a total. */
const AFFECTED_QUERIES = [
  'subscriptions', 'insurances', 'subscription', 'contracts', 'contract', 'buckets', 'bucket',
  'dashboard', 'dashboard-yearly', 'search', 'owners', 'categories', 'providers',
  'subscription-history', 'insurance-history',
]

interface FormValues {
  name: string
  company: string
  policyNumber: string
  interval: RecurringInterval
  recurringDate: string
  endDate: string
  amount: string
  currency: string
  categoryName: string
  ownerName: string
  notes: string
}

type FieldErrors = Partial<Record<keyof FormValues, string>>
type Suggestions = Record<string, string | number | null>

function toFormValues(kind: ContractKind, c?: Subscription | Insurance): FormValues {
  const insurance = c && 'insurer' in c ? c : undefined
  const subscription = c && !('insurer' in c) ? c : undefined
  return {
    name: c?.name ?? '',
    company: insurance?.insurer ?? subscription?.provider_name ?? '',
    policyNumber: insurance?.policy_number ?? '',
    interval: c?.recurring_interval ?? DEFAULT_INTERVAL[kind],
    recurringDate: c?.recurring_date ?? '',
    endDate: c?.end_date ?? '',
    amount: String(c?.amount ?? ''),
    currency: c?.currency ?? 'EUR',
    categoryName: c?.category_name ?? '',
    ownerName: c?.owner_name ?? '',
    notes: insurance?.notes ?? '',
  }
}

/** The form values under their API field names. */
function toApiFields(kind: ContractKind, v: FormValues): Record<string, string> {
  return {
    name: v.name,
    [kind === 'insurance' ? 'insurer' : 'provider_name']: v.company,
    recurring_interval: v.interval,
    recurring_date: v.recurringDate,
    end_date: v.endDate,
    amount: v.amount,
    currency: v.currency,
    category_name: v.categoryName,
    owner_name: v.ownerName,
    ...(kind === 'insurance' ? { policy_number: v.policyNumber, notes: v.notes } : {}),
  }
}

const FORM_KEY: Record<string, keyof FormValues> = {
  name: 'name',
  provider_name: 'company',
  insurer: 'company',
  policy_number: 'policyNumber',
  recurring_interval: 'interval',
  recurring_date: 'recurringDate',
  end_date: 'endDate',
  amount: 'amount',
  currency: 'currency',
  category_name: 'categoryName',
  owner_name: 'ownerName',
  notes: 'notes',
}

function validate(
  kind: ContractKind,
  v: FormValues,
  dates: { recurringDate: boolean; endDate: boolean },
): FieldErrors {
  const errors: FieldErrors = {}
  if (!v.name.trim()) errors.name = 'Enter a name.'
  if (!v.company.trim()) errors.company = 'Enter the company.'
  const amount = v.amount.trim()
  const n = Number(amount)
  const amountOk = amount !== '' && Number.isFinite(n) && (kind === 'insurance' ? n > 0 : n >= 0)
  if (!amountOk) {
    errors.amount =
      kind === 'insurance' ? 'Enter an amount greater than 0.' : 'Enter an amount of 0 or more.'
  }
  if (!/^[A-Z]{3}$/.test(v.currency)) errors.currency = 'Choose a currency.'
  if (!dates.recurringDate) errors.recurringDate = 'Enter a valid date.'
  if (!dates.endDate) errors.endDate = 'Enter a valid date.'
  return errors
}

function fileProblem(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : ''
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return `${file.name} is not a supported type. Use a PDF, image, or Word document.`
  }
  if (file.size > MAX_ATTACHMENT_BYTES) return `${file.name} is larger than 20 MB.`
  return null
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback
}

/** "Added Netflix. Next charge Dec 3." The charge sentence is left out when no date is known. */
function addedMessage(v: FormValues): string {
  const today = todayIso()
  const next = v.recurringDate
    ? nextDueDate(v.recurringDate, v.interval, today, v.endDate || null)
    : null
  const added = `Added ${v.name.trim()}.`
  if (!next) return added
  const date = new Date(`${next}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(next.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  })
  return `${added} Next charge ${date}.`
}

async function fetchNames(path: string): Promise<{ id: number; name: string }[]> {
  const data = await get<unknown>(path)
  return Array.isArray(data) ? (data as { id: number; name: string }[]) : []
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0 space-y-4">
      <legend className="mb-3 text-lead font-extrabold text-ink">{title}</legend>
      {children}
    </fieldset>
  )
}

interface SuggestFieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  options: { id: number; name: string }[]
  placeholder: string
  /** Shown when the typed value is not among the known options. */
  newHint: string
}

/** Free text with known values as suggestions, a clear button and a "will be created" hint. */
function SuggestField({ label, value, onChange, options, placeholder, newHint }: SuggestFieldProps) {
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const typed = value.trim()
  const isNew = typed !== '' && !options.some((o) => o.name.toLowerCase() === typed.toLowerCase())
  return (
    <div className="relative">
      <Field
        ref={inputRef}
        label={label}
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        helper={isNew ? `“${typed}” ${newHint}` : undefined}
        className={clsx(
          '[&_input::-webkit-calendar-picker-indicator]:hidden!',
          value && '[&_input]:pr-12',
        )}
      />
      {value ? (
        <IconButton
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
          className="absolute right-0.5 top-[1.7rem]"
        >
          <Icon icon={X} />
        </IconButton>
      ) : null}
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o.id} value={o.name} />
        ))}
      </datalist>
    </div>
  )
}

export default function ContractForm({
  bucketId,
  kind: initialKind,
  contract,
  onClose,
  onSaved,
}: Props) {
  const isEdit = !!contract
  const contractId = contract?.id ?? null
  const qc = useQueryClient()
  const uid = useId()
  const formId = `${uid}-form`
  const formRef = useRef<HTMLFormElement>(null)
  const scope = useBucketScope()
  const showToast = useToast()

  const [kind, setKind] = useState<ContractKind>(initialKind)
  const [targetBucket, setTargetBucket] = useState(bucketId)
  const [values, setValues] = useState<FormValues>(() => toFormValues(initialKind, contract))
  // Values as last confirmed by the server; the unsaved-changes guard compares against these.
  const [saved, setSaved] = useState<FormValues>(() => toFormValues(initialKind, contract))
  const [attempted, setAttempted] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const [recurringValid, setRecurringValid] = useState(true)
  const [endValid, setEndValid] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)

  const [attachments, setAttachments] = useState<Attachment[]>(contract?.attachments ?? [])
  const [uploading, setUploading] = useState(false)
  const [attachError, setAttachError] = useState('')
  const [suggested, setSuggested] = useState<Suggestions | null>(null)
  // Field values at upload time; a suggestion is skipped if the user edited that field since.
  const [suggestionBase, setSuggestionBase] = useState<Record<string, string>>({})
  const [suggestionNotice, setSuggestionNotice] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<Attachment | null>(null)

  const api = kind === 'insurance' ? insurancesApi : subscriptionsApi
  const noun = kind === 'insurance' ? 'insurance' : 'subscription'

  const providers = useQuery({
    queryKey: ['providers'],
    queryFn: () => fetchNames('/providers'),
    enabled: kind === 'subscription',
  })
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => fetchNames('/categories') })
  const owners = useQuery({
    queryKey: ['owners', targetBucket],
    queryFn: () => ownersApi.list(targetBucket),
  })

  const patch = (p: Partial<FormValues>) => setValues((prev) => ({ ...prev, ...p }))

  const changeKind = (next: ContractKind) => {
    // An untouched interval follows the default of the chosen kind.
    if (values.interval === saved.interval) {
      patch({ interval: DEFAULT_INTERVAL[next] })
      setSaved((prev) => ({ ...prev, interval: DEFAULT_INTERVAL[next] }))
    }
    setKind(next)
  }

  const fieldValues = toApiFields(kind, values)
  const validation = validate(kind, values, { recurringDate: recurringValid, endDate: endValid })
  const errors: FieldErrors = attempted ? validation : {}
  const isDirty = (Object.keys(saved) as (keyof FormValues)[]).some((k) => values[k] !== saved[k])

  const invalidate = useCallback(() => {
    for (const key of AFFECTED_QUERIES) void qc.invalidateQueries({ queryKey: [key] })
  }, [qc])

  useEffect(() => {
    if (focusTick === 0) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [focusTick])

  const saveMut = useMutation({
    mutationFn: (): Promise<Subscription | Insurance> => {
      // Explicit null (not undefined) so a cleared field is actually cleared on update.
      const common = {
        name: values.name.trim(),
        recurring_interval: values.interval,
        recurring_date: values.recurringDate || null,
        end_date: values.endDate || null,
        amount: Number(values.amount),
        currency: values.currency,
        category_name: values.categoryName || null,
        owner_name: values.ownerName || null,
      }
      if (kind === 'insurance') {
        const data = {
          ...common,
          insurer: values.company.trim(),
          policy_number: values.policyNumber || null,
          notes: values.notes || null,
        }
        return contractId
          ? insurancesApi.update(targetBucket, contractId, data)
          : insurancesApi.create(targetBucket, data)
      }
      const data = { ...common, provider_name: values.company.trim() }
      return contractId
        ? subscriptionsApi.update(targetBucket, contractId, data)
        : subscriptionsApi.create(targetBucket, data)
    },
    onSuccess: (record) => {
      invalidate()
      if (!isEdit) {
        const name = values.name.trim()
        showToast({
          message: addedMessage(values),
          undo: {
            run: async () => {
              await api.delete(targetBucket, record.id)
              invalidate()
            },
            done: `Removed ${name}.`,
            failed: `Couldn’t undo. ${name} is still in your contracts.`,
          },
        })
      }
      onSaved()
    },
  })

  const deleteMut = useMutation({
    mutationFn: (attachmentId: string) => {
      if (!contractId) throw new Error(`Save the ${noun} first.`)
      return api.deleteAttachment(targetBucket, contractId, attachmentId)
    },
    onSuccess: (_data, attachmentId) => {
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
      setDeleteTarget(null)
      invalidate()
    },
  })

  const handleFiles = async (incoming: File[]) => {
    if (!contractId || incoming.length === 0) return
    setSuggestionNotice('')
    const problems: string[] = []
    const files = incoming.filter((file) => {
      const problem = fileProblem(file)
      if (problem) problems.push(problem)
      return !problem
    })
    setAttachError(problems.join(' '))
    if (files.length === 0) return

    const base = fieldValues
    setUploading(true)
    try {
      for (const file of files) {
        try {
          const result = await api.uploadAttachment(targetBucket, contractId, file)
          setAttachments((prev) => [...prev, result.attachment])
          const updates = result.suggested_updates
          if (Object.keys(updates).length > 0) {
            setSuggested((prev) => ({ ...prev, ...updates }))
            setSuggestionBase((prev) => ({
              ...prev,
              ...Object.fromEntries(Object.keys(updates).map((f) => [f, base[f]])),
            }))
          }
        } catch (e) {
          problems.push(`${file.name} could not be uploaded: ${errorMessage(e, 'try again.')}`)
        }
      }
      setAttachError(problems.join(' '))
      invalidate()
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = async (a: Attachment) => {
    if (!contractId) return
    setAttachError('')
    try {
      await api.downloadAttachment(targetBucket, contractId, a.id, a.filename)
    } catch (e) {
      setAttachError(`${a.filename} could not be downloaded: ${errorMessage(e, 'try again.')}`)
    }
  }

  const handleApplyUpdates = async (selected: Suggestions) => {
    if (!contractId) return
    const conflicts = Object.keys(selected).filter((f) => fieldValues[f] !== suggestionBase[f])
    const toApply = Object.fromEntries(
      Object.entries(selected).filter(([f]) => !conflicts.includes(f)),
    )
    const notice = conflicts.length
      ? `Kept your edits to ${conflicts.map((f) => FIELD_LABELS[f] ?? f).join(', ')}.`
      : ''

    if (Object.keys(toApply).length > 0) {
      const updated = await api.update(targetBucket, contractId, toApply)
      const server = toFormValues(kind, updated)
      const applied: Partial<FormValues> = Object.fromEntries(
        Object.keys(toApply)
          .filter((f) => f in FORM_KEY)
          .map((f) => [FORM_KEY[f], server[FORM_KEY[f]]]),
      )
      setValues((prev) => ({ ...prev, ...applied }))
      setSaved((prev) => ({ ...prev, ...applied }))
      invalidate()
    }
    setSuggested(null)
    setSuggestionNotice(notice)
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
  const showBucket = !isEdit && scope.bucketId === 'all' && scope.buckets.length > 0

  return (
    <>
      <Sheet
        title={isEdit ? 'Edit contract' : 'Add contract'}
        onClose={onClose}
        dirty={isDirty}
        busy={saveMut.isPending || deleteTarget !== null}
        widthClass="max-md:h-[92dvh] md:max-w-[560px]"
      >
        <form id={formId} ref={formRef} onSubmit={onSubmit} noValidate className="space-y-8">
          <Group title="Contract">
            <Field
              label="Name"
              data-autofocus
              value={values.name}
              onChange={(e) => patch({ name: e.target.value })}
              aria-required="true"
              error={errors.name}
              placeholder={
                kind === 'insurance' ? 'e.g. Household contents' : 'e.g. Netflix Premium'
              }
            />
            <Field
              label="Company"
              list={`${uid}-providers`}
              value={values.company}
              onChange={(e) => patch({ company: e.target.value })}
              aria-required="true"
              error={errors.company}
              placeholder={kind === 'insurance' ? 'e.g. Allianz' : 'e.g. Netflix'}
            />
            <datalist id={`${uid}-providers`}>
              {kind === 'subscription'
                ? providers.data?.map((p) => <option key={p.id} value={p.name} />)
                : null}
            </datalist>
            {!isEdit ? (
              <div>
                <p aria-hidden="true" className="mb-1.5 text-caption font-bold text-ink">
                  Kind
                </p>
                <SegmentedControl
                  label="Kind"
                  value={kind}
                  options={KIND_OPTIONS}
                  onChange={changeKind}
                />
              </div>
            ) : null}
          </Group>

          <Group title="Money">
            <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-start gap-3">
              <Field
                label="Amount"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={values.amount}
                onChange={(e) => patch({ amount: e.target.value })}
                aria-required="true"
                error={errors.amount}
                placeholder="9.99"
                className="[&_input]:[appearance:textfield] [&_input]:tabular-nums [&_input::-webkit-inner-spin-button]:appearance-none"
              />
              <Field
                as="select"
                label="Currency"
                value={values.currency}
                onChange={(e) => patch({ currency: e.target.value })}
                error={errors.currency}
              >
                {currencyOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Field>
            </div>
            <Field
              as="select"
              label="How often"
              value={values.interval}
              onChange={(e) => patch({ interval: e.target.value as RecurringInterval })}
              aria-required="true"
            >
              {Object.entries(INTERVAL_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Field>
            <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 sm:gap-3">
              <DateField
                label="Last payment"
                hint="The next charge is worked out from this."
                value={values.recurringDate}
                onChange={(v) => patch({ recurringDate: v })}
                onValidityChange={setRecurringValid}
              />
              <DateField
                label="Ends"
                hint="Leave empty if it keeps running."
                value={values.endDate}
                onChange={(v) => patch({ endDate: v })}
                onValidityChange={setEndValid}
              />
            </div>
          </Group>

          <Group title="Who">
            {showBucket ? (
              <Field
                as="select"
                label="Bucket"
                value={targetBucket}
                onChange={(e) => setTargetBucket(e.target.value)}
              >
                {scope.buckets.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Field>
            ) : null}
            <SuggestField
              label="Owner"
              value={values.ownerName}
              onChange={(ownerName) => patch({ ownerName })}
              options={owners.data ?? []}
              placeholder="e.g. Alex"
              newHint="is a new owner and will be created on save."
            />
            <SuggestField
              label="Category"
              value={values.categoryName}
              onChange={(categoryName) => patch({ categoryName })}
              options={categories.data ?? []}
              placeholder={kind === 'insurance' ? 'e.g. Health' : 'e.g. Streaming'}
              newHint="is a new category and will be created on save."
            />
            {categories.isError ? (
              <Notice
                variant="warning"
                action={
                  <Button variant="secondary" size="sm" onClick={() => void categories.refetch()}>
                    Try again
                  </Button>
                }
              >
                Couldn’t load your categories. You can still type one.
              </Notice>
            ) : null}
          </Group>

          {kind === 'insurance' ? (
            <div>
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-controls={`${uid}-more`}
                onClick={() => setMoreOpen((o) => !o)}
                className="flex min-h-11 w-full items-center justify-between gap-3 text-lead font-extrabold text-ink"
              >
                More
                <Icon
                  icon={ChevronDown}
                  className={clsx('text-action-text', moreOpen && 'rotate-180')}
                />
              </button>
              <div id={`${uid}-more`} hidden={!moreOpen} className="space-y-4 pt-2">
                <Field
                  label="Policy number"
                  value={values.policyNumber}
                  onChange={(e) => patch({ policyNumber: e.target.value })}
                  placeholder="e.g. POL-123456"
                />
                <Field
                  as="textarea"
                  label="Notes"
                  rows={3}
                  value={values.notes}
                  onChange={(e) => patch({ notes: e.target.value })}
                />
              </div>
            </div>
          ) : null}
        </form>

        <section
          aria-labelledby={`${uid}-documents`}
          className="mt-8 space-y-3 border-t border-hairline pt-6"
        >
          <h3 id={`${uid}-documents`} className="text-lead font-extrabold text-ink">
            Documents
          </h3>
          {!contractId ? (
            <p className="text-caption text-ink-soft">
              Add the contract first, then open it again to attach documents.
            </p>
          ) : (
            <>
              {attachments.length > 0 ? (
                <ul aria-label="Attached documents" className="divide-y divide-hairline">
                  {attachments.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 py-1">
                      <Icon icon={FileText} className="shrink-0 text-ink-soft" />
                      <span className="min-w-0 flex-1 truncate text-body text-ink" title={a.filename}>
                        {a.filename}
                      </span>
                      <span className="num shrink-0 text-caption text-ink-soft">
                        {formatSize(a.size_bytes)}
                      </span>
                      <IconButton
                        aria-label={`Download ${a.filename}`}
                        onClick={() => void handleDownload(a)}
                      >
                        <Icon icon={Download} />
                      </IconButton>
                      <IconButton
                        aria-label={`Delete ${a.filename}`}
                        onClick={() => {
                          deleteMut.reset()
                          setDeleteTarget(a)
                        }}
                      >
                        <Icon icon={Trash2} />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              ) : null}
              <FileDropZone
                onFiles={(files) => void handleFiles(files)}
                accept={ACCEPTED_EXTENSIONS.join(',')}
                multiple
                disabled={uploading}
                ariaLabel="Attach documents"
                label="Drop files here, or click to choose"
                hint="PDF, image, or Word document · max 20 MB each"
                className="py-5"
              />
              {uploading ? (
                <p role="status" className="text-caption text-ink-soft">
                  Uploading…
                </p>
              ) : null}
              {attachError ? <Notice variant="danger">{attachError}</Notice> : null}
              {suggestionNotice ? <Notice variant="info">{suggestionNotice}</Notice> : null}
              {suggested ? (
                <FieldUpdateReview
                  key={Object.keys(suggested).join()}
                  updates={suggested}
                  currentValues={fieldValues}
                  fieldLabels={FIELD_LABELS}
                  onApply={handleApplyUpdates}
                  onDismiss={() => setSuggested(null)}
                />
              ) : null}
            </>
          )}
        </section>

        {contractId ? (
          <div className="pb-4">
            <ChangeHistory
              queryKey={[`${noun}-history`, targetBucket, contractId]}
              queryFn={() => api.getHistory(targetBucket, contractId)}
              fieldLabels={FIELD_LABELS}
              currency={saved.currency}
            />
          </div>
        ) : null}

        <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-6 space-y-3 border-t border-hairline bg-surface px-5 py-3 md:-mx-6 md:-mb-6 md:px-6 md:py-4">
          {saveMut.isError ? (
            <Notice variant="danger">
              {errorMessage(saveMut.error, `Couldn’t save the ${noun}. Try again.`)}
            </Notice>
          ) : null}
          <div className="flex gap-3 md:justify-end">
            <Button
              variant="secondary"
              onClick={cancel}
              disabled={saveMut.isPending}
              className="whitespace-nowrap max-md:flex-1 max-[360px]:px-3"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              loading={saveMut.isPending}
              className="whitespace-nowrap max-md:flex-1 max-[360px]:px-3"
            >
              {saveMut.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add contract'}
            </Button>
          </div>
        </div>
      </Sheet>

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete document?"
          message={`Delete ${deleteTarget.filename}? This cannot be undone.`}
          confirmLabel="Delete"
          pending={deleteMut.isPending}
          error={
            deleteMut.isError
              ? errorMessage(deleteMut.error, 'Couldn’t delete the document. Try again.')
              : null
          }
          onConfirm={() => deleteMut.mutate(deleteTarget.id)}
          onCancel={() => {
            deleteMut.reset()
            setDeleteTarget(null)
          }}
        />
      ) : null}
    </>
  )
}
