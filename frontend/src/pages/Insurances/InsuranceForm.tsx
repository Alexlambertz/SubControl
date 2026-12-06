/**
 * Modal form for creating and editing insurances, including a policy
 * documents panel once the insurance has been saved.
 */

import { useId, useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Paperclip, Download, Trash2, FileText, X } from 'lucide-react'
import { insurancesApi } from '../../api/insurances'
import { ownersApi } from '../../api/owners'
import { get } from '../../api/client'
import DateField from '../../components/DateField'
import FieldUpdateReview from '../../components/FieldUpdateReview'
import ChangeHistory from '../../components/ChangeHistory'
import ConfirmDialog from '../../components/ConfirmDialog'
import FileDropZone from '../../components/FileDropZone'
import Modal from '../../components/Modal'
import type { Attachment, Insurance, RecurringInterval } from '../../types'
import { INTERVAL_LABELS } from '../../types'

async function fetchCategories(): Promise<{ id: number; name: string }[]> {
  const data = await get<{ id: number; name: string }[] | unknown>('/categories')
  return Array.isArray(data) ? data : []
}

const ACCEPT = '.pdf,.png,.jpg,.jpeg,.doc,.docx'
const ACCEPTED_EXTENSIONS = ACCEPT.split(',')
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

const LABEL_CLS = 'block text-sm font-medium text-gray-700 mb-1'
const LEGEND_CLS = 'text-sm font-semibold text-gray-900 mb-3'

function inputCls(invalid: boolean, extra = ''): string {
  return `w-full border rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-blue-500 outline-none ${
    invalid ? 'border-red-600' : 'border-gray-200'
  } ${extra}`
}

const FIELD_LABELS: Record<string, string> = {
  name: 'Name',
  insurer: 'Insurer',
  policy_number: 'Policy number',
  recurring_interval: 'Premium interval',
  recurring_date: 'Last payment date',
  end_date: 'End date',
  amount: 'Amount',
  currency: 'Currency',
  category_name: 'Category',
  owner_name: 'Owner',
  notes: 'Notes',
}

interface FormValues {
  name: string
  insurer: string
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

type FieldKey = 'name' | 'insurer' | 'amount' | 'currency'
type FieldErrors = Partial<Record<FieldKey, string>>

const FIELD_ORDER: FieldKey[] = ['name', 'insurer', 'amount', 'currency']

function isFieldKey(key: string): key is FieldKey {
  return (FIELD_ORDER as string[]).includes(key)
}

function toFormValues(ins?: Insurance): FormValues {
  return {
    name: ins?.name ?? '',
    insurer: ins?.insurer ?? '',
    policyNumber: ins?.policy_number ?? '',
    interval: ins?.recurring_interval ?? 'yearly',
    recurringDate: ins?.recurring_date ?? '',
    endDate: ins?.end_date ?? '',
    amount: String(ins?.amount ?? ''),
    currency: ins?.currency ?? 'EUR',
    categoryName: ins?.category_name ?? '',
    ownerName: ins?.owner_name ?? '',
    notes: ins?.notes ?? '',
  }
}

function fieldError(field: FieldKey, v: FormValues): string | undefined {
  switch (field) {
    case 'name':
      return v.name.trim() ? undefined : 'Enter a name for this insurance.'
    case 'insurer':
      return v.insurer.trim() ? undefined : 'Enter the insurer.'
    case 'amount': {
      const n = Number(v.amount)
      return v.amount.trim() !== '' && Number.isFinite(n) && n > 0
        ? undefined
        : 'Enter an amount greater than 0.'
    }
    case 'currency':
      return /^[A-Z]{3}$/.test(v.currency) ? undefined : 'Use a 3-letter currency code, such as EUR.'
  }
}

function checkFile(file: File): string | null {
  const dot = file.name.lastIndexOf('.')
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : ''
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    return `${file.name} is not a supported type. Use a PDF, image, or Word document.`
  }
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is larger than 20 MB.`
  return null
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function Required() {
  return (
    <span aria-hidden="true" className="text-red-700">
      {' '}*
    </span>
  )
}

function FieldMessage({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-1 text-xs text-red-700">
      {message}
    </p>
  )
}

interface Props {
  bucketId: string
  insurance?: Insurance
  onClose: () => void
  onSaved: () => void
}

export default function InsuranceForm({ bucketId, insurance, onClose, onSaved }: Props) {
  const isEdit = !!insurance
  const qc = useQueryClient()
  const uid = useId()
  const dom = (key: string) => `${uid}-${key}`

  const [values, setValues] = useState<FormValues>(() => toFormValues(insurance))
  // Last state the server confirmed; the form is dirty when values diverge.
  const [baseline, setBaseline] = useState<FormValues>(() => toFormValues(insurance))
  const [errors, setErrors] = useState<FieldErrors>({})
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline)

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    const next = { ...values, [key]: value }
    setValues(next)
    if (isFieldKey(key) && errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: fieldError(key, next) }))
    }
  }

  // Attachments — only manageable once the insurance exists (edit mode);
  // a brand-new insurance is saved (and the modal closes) before it has an
  // id to attach files to.
  const [attachments, setAttachments] = useState<Attachment[]>(
    insurance?.attachments ?? [],
  )
  const insuranceId = insurance?.id ?? null
  const [uploading, setUploading] = useState(false)
  const [attachError, setAttachError] = useState('')
  const [attachmentToDelete, setAttachmentToDelete] = useState<Attachment | null>(null)
  const [suggestedUpdates, setSuggestedUpdates] = useState<Record<string, string | number | null> | null>(null)

  const {
    data: categories = [],
    isError: categoriesError,
    refetch: refetchCategories,
  } = useQuery({
    queryKey: ['categories'],
    queryFn: fetchCategories,
  })

  const { data: owners = [] } = useQuery({
    queryKey: ['owners', bucketId],
    queryFn: () => ownersApi.list(bucketId),
  })

  const saveMut = useMutation({
    mutationFn: () => {
      const data = {
        name: values.name.trim(),
        insurer: values.insurer.trim(),
        // Explicit null (not undefined) so a cleared field is actually
        // cleared on update — omitting the key would be indistinguishable
        // from "leave this field alone" server-side.
        policy_number: values.policyNumber || null,
        recurring_interval: values.interval,
        recurring_date: values.recurringDate || null,
        end_date: values.endDate || null,
        amount: parseFloat(values.amount),
        currency: values.currency,
        category_name: values.categoryName || null,
        owner_name: values.ownerName || null,
        notes: values.notes || null,
      }
      return isEdit
        ? insurancesApi.update(bucketId, insurance!.id, data)
        : insurancesApi.create(bucketId, data)
    },
    onSuccess: onSaved,
  })

  const deleteAttMut = useMutation({
    mutationFn: (attachmentId: string) => {
      if (!insuranceId) throw new Error('Save the insurance first.')
      return insurancesApi.deleteAttachment(bucketId, insuranceId, attachmentId)
    },
    onSuccess: (_data, attachmentId) => {
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
      qc.invalidateQueries({ queryKey: ['insurances', bucketId] })
      setAttachmentToDelete(null)
    },
  })

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const found: FieldErrors = {}
    for (const field of FIELD_ORDER) {
      const message = fieldError(field, values)
      if (message) found[field] = message
    }
    setErrors(found)
    const first = FIELD_ORDER.find((field) => found[field])
    if (first) {
      document.getElementById(dom(first))?.focus()
      return
    }
    saveMut.mutate()
  }

  const handleFiles = async (files: File[]) => {
    if (!insuranceId || files.length === 0) return
    const problems: string[] = []
    const valid = files.filter((file) => {
      const problem = checkFile(file)
      if (problem) problems.push(problem)
      return !problem
    })
    setAttachError(problems.join(' '))
    if (valid.length === 0) return

    setUploading(true)
    try {
      for (const file of valid) {
        try {
          const result = await insurancesApi.uploadAttachment(bucketId, insuranceId, file)
          setAttachments((prev) => [...prev, result.attachment])
          if (Object.keys(result.suggested_updates).length > 0) {
            setSuggestedUpdates((prev) => ({ ...prev, ...result.suggested_updates }))
          }
        } catch (e) {
          problems.push(`${file.name} could not be uploaded: ${errorMessage(e, 'try again')}`)
        }
      }
      setAttachError(problems.join(' '))
      qc.invalidateQueries({ queryKey: ['insurances', bucketId] })
    } finally {
      setUploading(false)
    }
  }

  const handleDownload = async (a: Attachment) => {
    if (!insuranceId) return
    setAttachError('')
    try {
      await insurancesApi.downloadAttachment(bucketId, insuranceId, a.id, a.filename)
    } catch (e) {
      setAttachError(`${a.filename} could not be downloaded: ${errorMessage(e, 'try again')}`)
    }
  }

  const currentFieldValues: Record<string, unknown> = {
    name: values.name,
    insurer: values.insurer,
    policy_number: values.policyNumber,
    recurring_interval: values.interval,
    recurring_date: values.recurringDate,
    end_date: values.endDate,
    amount: values.amount,
    currency: values.currency,
    category_name: values.categoryName,
    owner_name: values.ownerName,
    notes: values.notes,
  }

  const handleApplyUpdates = async (selected: Record<string, string | number | null>) => {
    if (!insuranceId) return
    setAttachError('')
    let updated: Insurance
    try {
      updated = await insurancesApi.update(bucketId, insuranceId, selected)
    } catch (e) {
      setAttachError(`The suggested changes could not be applied: ${errorMessage(e, 'try again')}`)
      return
    }
    const patch: Partial<FormValues> = {}
    if ('name' in selected) patch.name = updated.name
    if ('insurer' in selected) patch.insurer = updated.insurer
    if ('policy_number' in selected) patch.policyNumber = updated.policy_number ?? ''
    if ('recurring_interval' in selected) patch.interval = updated.recurring_interval
    if ('recurring_date' in selected) patch.recurringDate = updated.recurring_date ?? ''
    if ('end_date' in selected) patch.endDate = updated.end_date ?? ''
    if ('amount' in selected) patch.amount = String(updated.amount)
    if ('currency' in selected) patch.currency = updated.currency
    if ('category_name' in selected) patch.categoryName = updated.category_name ?? ''
    if ('owner_name' in selected) patch.ownerName = updated.owner_name ?? ''
    if ('notes' in selected) patch.notes = updated.notes ?? ''
    setValues((prev) => ({ ...prev, ...patch }))
    setBaseline((prev) => ({ ...prev, ...patch }))
    setSuggestedUpdates(null)
    qc.invalidateQueries({ queryKey: ['insurances', bucketId] })
    qc.invalidateQueries({ queryKey: ['insurance-history', bucketId, insuranceId] })
  }

  const categoryIsNew =
    values.categoryName.trim() !== '' &&
    !categories.some((c) => c.name.toLowerCase() === values.categoryName.trim().toLowerCase())
  const ownerIsNew =
    values.ownerName.trim() !== '' &&
    !owners.some((o) => o.name.toLowerCase() === values.ownerName.trim().toLowerCase())

  const formId = dom('form')
  const saveError = saveMut.isError ? errorMessage(saveMut.error, 'Could not save. Try again.') : ''

  return (
    <>
      <Modal
        title={isEdit ? 'Edit insurance' : 'Add insurance'}
        onClose={onClose}
        dirty={dirty}
        busy={saveMut.isPending}
        widthClass="max-w-lg"
      >
        <form id={formId} noValidate onSubmit={handleSubmit} className="px-6 pt-4 space-y-6">
          <p className="text-xs text-gray-600">Fields marked * are required.</p>

          <fieldset className="space-y-4 min-w-0">
            <legend className={LEGEND_CLS}>Insurance</legend>

            <div>
              <label htmlFor={dom('name')} className={LABEL_CLS}>
                Name<Required />
              </label>
              <input
                id={dom('name')}
                data-autofocus
                value={values.name}
                onChange={(e) => set('name', e.target.value)}
                className={inputCls(!!errors.name)}
                placeholder="e.g. Household contents"
                aria-required="true"
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? dom('name-error') : undefined}
              />
              <FieldMessage id={dom('name-error')} message={errors.name} />
            </div>

            <div>
              <label htmlFor={dom('insurer')} className={LABEL_CLS}>
                Insurer<Required />
              </label>
              <input
                id={dom('insurer')}
                value={values.insurer}
                onChange={(e) => set('insurer', e.target.value)}
                className={inputCls(!!errors.insurer)}
                placeholder="e.g. Allianz"
                aria-required="true"
                aria-invalid={!!errors.insurer}
                aria-describedby={errors.insurer ? dom('insurer-error') : undefined}
              />
              <FieldMessage id={dom('insurer-error')} message={errors.insurer} />
            </div>

            <div>
              <label htmlFor={dom('policy-number')} className={LABEL_CLS}>
                Policy number
              </label>
              <input
                id={dom('policy-number')}
                value={values.policyNumber}
                onChange={(e) => set('policyNumber', e.target.value)}
                className={inputCls(false)}
                placeholder="e.g. POL-123456"
              />
            </div>

            <div>
              <label htmlFor={dom('category')} className={LABEL_CLS}>
                Category
              </label>
              <div className="relative">
                <input
                  id={dom('category')}
                  list={dom('categories-list')}
                  value={values.categoryName}
                  onChange={(e) => set('categoryName', e.target.value)}
                  className={inputCls(false, values.categoryName ? 'pr-9' : '')}
                  placeholder="e.g. Health"
                  autoComplete="off"
                  aria-describedby={categoryIsNew || categoriesError ? dom('category-hint') : undefined}
                />
                {values.categoryName && (
                  <button
                    type="button"
                    onClick={() => set('categoryName', '')}
                    aria-label="Clear category"
                    title="Clear category"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-gray-500 hover:text-gray-700 transition"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <datalist id={dom('categories-list')}>
                {categories.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
              {categoriesError ? (
                <p id={dom('category-hint')} className="mt-1 text-xs text-amber-800">
                  Known categories could not be loaded.{' '}
                  <button type="button" onClick={() => refetchCategories()} className="underline font-medium">
                    Try again
                  </button>
                </p>
              ) : categoryIsNew ? (
                <p id={dom('category-hint')} className="mt-1 text-xs text-gray-600">
                  “{values.categoryName.trim()}” is a new category and will be created on save.
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor={dom('owner')} className={LABEL_CLS}>
                Owner
              </label>
              <div className="relative">
                <input
                  id={dom('owner')}
                  list={dom('owners-list')}
                  value={values.ownerName}
                  onChange={(e) => set('ownerName', e.target.value)}
                  className={inputCls(false, values.ownerName ? 'pr-9' : '')}
                  placeholder="e.g. Alex"
                  autoComplete="off"
                  aria-describedby={ownerIsNew ? dom('owner-hint') : undefined}
                />
                {values.ownerName && (
                  <button
                    type="button"
                    onClick={() => set('ownerName', '')}
                    aria-label="Clear owner"
                    title="Clear owner"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 text-gray-500 hover:text-gray-700 transition"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <datalist id={dom('owners-list')}>
                {owners.map((o) => <option key={o.id} value={o.name} />)}
              </datalist>
              {ownerIsNew ? (
                <p id={dom('owner-hint')} className="mt-1 text-xs text-gray-600">
                  “{values.ownerName.trim()}” is a new owner and will be created on save.
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor={dom('notes')} className={LABEL_CLS}>
                Notes
              </label>
              <textarea
                id={dom('notes')}
                value={values.notes}
                onChange={(e) => set('notes', e.target.value)}
                className={inputCls(false)}
                rows={2}
                placeholder="Optional notes…"
              />
            </div>
          </fieldset>

          <fieldset className="space-y-4 min-w-0">
            <legend className={LEGEND_CLS}>Premium</legend>

            <div>
              <label htmlFor={dom('interval')} className={LABEL_CLS}>
                Premium interval<Required />
              </label>
              <select
                id={dom('interval')}
                value={values.interval}
                onChange={(e) => set('interval', e.target.value as RecurringInterval)}
                className={inputCls(false)}
                aria-required="true"
              >
                {(Object.entries(INTERVAL_LABELS) as [RecurringInterval, string][]).map(
                  ([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ),
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <DateField
                  label="Last payment date"
                  value={values.recurringDate}
                  onChange={(v) => set('recurringDate', v)}
                />
              </div>
              <div className="min-w-0">
                <DateField
                  label={<>End date <span className="text-gray-600 font-normal">(optional)</span></>}
                  value={values.endDate}
                  onChange={(v) => set('endDate', v)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor={dom('amount')} className={LABEL_CLS}>
                  Amount<Required />
                </label>
                <input
                  id={dom('amount')}
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={values.amount}
                  onChange={(e) => set('amount', e.target.value)}
                  className={inputCls(!!errors.amount)}
                  placeholder="120.00"
                  aria-required="true"
                  aria-invalid={!!errors.amount}
                  aria-describedby={errors.amount ? dom('amount-error') : undefined}
                />
                <FieldMessage id={dom('amount-error')} message={errors.amount} />
              </div>
              <div>
                <label htmlFor={dom('currency')} className={LABEL_CLS}>
                  Currency<Required />
                </label>
                <input
                  id={dom('currency')}
                  value={values.currency}
                  onChange={(e) => set('currency', e.target.value.toUpperCase())}
                  maxLength={3}
                  autoComplete="off"
                  autoCapitalize="characters"
                  className={inputCls(!!errors.currency)}
                  placeholder="EUR"
                  aria-required="true"
                  aria-invalid={!!errors.currency}
                  aria-describedby={errors.currency ? dom('currency-error') : undefined}
                />
                <FieldMessage id={dom('currency-error')} message={errors.currency} />
              </div>
            </div>
          </fieldset>
        </form>

        {/* ── Policy documents ──────────────────────────────────────────────── */}
        <section
          aria-labelledby={dom('docs-heading')}
          className="mt-6 px-6 pt-5 pb-4 border-t border-gray-100 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Paperclip size={15} className="text-gray-500" aria-hidden="true" />
            <h3 id={dom('docs-heading')} className="text-sm font-semibold text-gray-900">
              Policy documents
            </h3>
          </div>

          {!insuranceId ? (
            <p className="text-xs text-gray-600">
              Save the insurance first, then edit it again to attach policy documents.
            </p>
          ) : (
            <>
              {attachments.length > 0 && (
                <ul
                  aria-label="Attached policy documents"
                  className="divide-y divide-gray-100 border border-gray-100 rounded-lg overflow-hidden"
                >
                  {attachments.map((a) => (
                    <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <FileText size={15} className="text-gray-500 shrink-0" aria-hidden="true" />
                      <span className="flex-1 min-w-0 truncate text-gray-700" title={a.filename}>
                        {a.filename}
                      </span>
                      <span className="text-xs text-gray-600 shrink-0">{formatSize(a.size_bytes)}</span>
                      <button
                        type="button"
                        onClick={() => handleDownload(a)}
                        aria-label={`Download ${a.filename}`}
                        title="Download"
                        className="p-2.5 text-gray-500 hover:text-blue-700 rounded-lg transition shrink-0"
                      >
                        <Download size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteAttMut.reset()
                          setAttachmentToDelete(a)
                        }}
                        aria-label={`Delete ${a.filename}`}
                        title="Delete"
                        className="p-2.5 text-gray-500 hover:text-red-700 rounded-lg transition shrink-0"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <FileDropZone
                onFiles={handleFiles}
                accept={ACCEPT}
                multiple
                disabled={uploading}
                label={uploading ? 'Uploading…' : 'Drop files here, or click to browse'}
                hint="PDF, image, or Word document · max 20 MB each"
                ariaLabel="Upload policy documents"
              />
              <p role="status" className="text-xs text-gray-600 empty:hidden">
                {uploading ? 'Uploading…' : ''}
              </p>

              {attachError && (
                <p role="alert" className="text-xs text-red-700">
                  {attachError}
                </p>
              )}

              {suggestedUpdates && (
                <FieldUpdateReview
                  updates={suggestedUpdates}
                  currentValues={currentFieldValues}
                  fieldLabels={FIELD_LABELS}
                  onApply={handleApplyUpdates}
                  onDismiss={() => setSuggestedUpdates(null)}
                />
              )}
            </>
          )}
        </section>

        {/* ── Change history ──────────────────────────────────────────────── */}
        {isEdit && insuranceId && (
          <div className="px-6 pb-4">
            <ChangeHistory
              queryKey={['insurance-history', bucketId, insuranceId]}
              queryFn={() => insurancesApi.getHistory(bucketId, insuranceId)}
              fieldLabels={FIELD_LABELS}
            />
          </div>
        )}

        {/* ── Save footer (sticky) ────────────────────────────────────────── */}
        <div className="sticky bottom-0 z-10 bg-white border-t border-gray-100 px-6 py-4 space-y-3">
          {saveError && (
            <p role="alert" className="text-sm text-red-700">
              {saveError}
            </p>
          )}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saveMut.isPending}
              className="px-4 py-2.5 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form={formId}
              disabled={saveMut.isPending}
              className="px-4 py-2.5 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-60"
            >
              {saveMut.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Add insurance'}
            </button>
          </div>
        </div>
      </Modal>

      {attachmentToDelete && (
        <ConfirmDialog
          title="Delete document"
          message={`Delete "${attachmentToDelete.filename}"? This cannot be undone.`}
          confirmLabel="Delete"
          pending={deleteAttMut.isPending}
          error={
            deleteAttMut.isError
              ? errorMessage(deleteAttMut.error, 'Could not delete the document. Try again.')
              : null
          }
          onConfirm={() => deleteAttMut.mutate(attachmentToDelete.id)}
          onCancel={() => setAttachmentToDelete(null)}
        />
      )}
    </>
  )
}
