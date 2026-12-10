import type { BulkEditField } from '../../components/BulkEditModal'
import { insurancesApi, type InsurancePayload } from '../../api/insurances'
import { subscriptionsApi, type SubscriptionPayload } from '../../api/subscriptions'
import { INTERVAL_LABELS } from '../../types'
import type { Contract } from './model'

export type BulkUpdate = Record<string, string | number | null>

const SHARED: BulkEditField[] = [
  { key: 'name', label: 'Name', type: 'text', nullable: false },
  { key: 'company', label: 'Company', type: 'text', nullable: false },
  {
    key: 'recurring_interval',
    label: 'How often',
    type: 'select',
    options: Object.entries(INTERVAL_LABELS).map(([value, label]) => ({ value, label })),
    nullable: false,
  },
  { key: 'recurring_date', label: 'Last payment', type: 'date' },
  { key: 'end_date', label: 'Ends', type: 'date' },
  { key: 'amount', label: 'Amount', type: 'number', nullable: false, step: '0.01', min: 0 },
  { key: 'currency', label: 'Currency', type: 'text', nullable: false },
  { key: 'category_name', label: 'Category', type: 'text' },
  { key: 'owner_name', label: 'Owner', type: 'text' },
]

const INSURANCE_ONLY: BulkEditField[] = [
  { key: 'policy_number', label: 'Policy number', type: 'text' },
  { key: 'notes', label: 'Notes', type: 'text' },
]

export function bulkFieldsFor(selection: Contract[]): { fields: BulkEditField[]; note?: string } {
  const insurances = selection.filter((c) => c.kind === 'insurance').length
  if (insurances === 0) return { fields: SHARED }
  if (insurances === selection.length) return { fields: [...SHARED, ...INSURANCE_ONLY] }
  return {
    fields: SHARED,
    note: 'You selected subscriptions and insurance, so only fields both have are offered. Select insurance only to change policy number or notes.',
  }
}

/** One request per contract, so a failure can be reported for exactly that row. */
export function applyBulkUpdate(c: Contract, update: BulkUpdate) {
  const { company, ...rest } = update
  if (c.kind === 'insurance') {
    const data = { ...rest, ...(company !== undefined && { insurer: company }) } as Partial<InsurancePayload>
    return insurancesApi.bulkUpdate(c.bucketId, [c.id], data)
  }
  const data = { ...rest, ...(company !== undefined && { provider_name: company }) } as Partial<SubscriptionPayload>
  return subscriptionsApi.bulkUpdate(c.bucketId, [c.id], data)
}
