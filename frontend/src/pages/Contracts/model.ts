/** Subscriptions and insurances as one "contract" list: adapters, filters, grouping, review logic. */

import type { Insurance, RecurringInterval, Subscription } from '../../types'
import { INTERVAL_LABELS } from '../../types'
import { addDays, dueDateInMonth, nextDueDate } from './dueDate'

export type ContractKind = 'subscription' | 'insurance'
export type KindFilter = ContractKind | 'all'

export interface Contract {
  /** Unique across both kinds. */
  key: string
  kind: ContractKind
  id: string
  bucketId: string
  name: string
  company: string | null
  /** Fetched company logo; insurances have none. */
  imageUrl: string | null
  interval: RecurringInterval
  recurringDate: string | null
  endDate: string | null
  amount: number
  currency: string
  category: string | null
  owner: string | null
  createdAt: string
  documents: number
  ignoreDuplicate: boolean
  /** Present for subscriptions; the duplicate review works on the full record. */
  subscription?: Subscription
}

export function fromSubscription(s: Subscription): Contract {
  return {
    key: `subscription:${s.id}`,
    kind: 'subscription',
    id: s.id,
    bucketId: s.bucket_id,
    name: s.name,
    company: s.provider_name,
    imageUrl: s.image_url,
    interval: s.recurring_interval,
    recurringDate: s.recurring_date,
    endDate: s.end_date,
    amount: s.amount,
    currency: s.currency,
    category: s.category_name,
    owner: s.owner_name,
    createdAt: s.created_at,
    documents: s.attachments?.length ?? 0,
    ignoreDuplicate: s.ignore_duplicate,
    subscription: s,
  }
}

export function fromInsurance(i: Insurance): Contract {
  return {
    key: `insurance:${i.id}`,
    kind: 'insurance',
    id: i.id,
    bucketId: i.bucket_id,
    name: i.name,
    company: i.insurer,
    imageUrl: null,
    interval: i.recurring_interval,
    recurringDate: i.recurring_date,
    endDate: i.end_date,
    amount: i.amount,
    currency: i.currency,
    category: i.category_name,
    owner: i.owner_name,
    createdAt: i.created_at,
    documents: i.attachments?.length ?? 0,
    ignoreDuplicate: false,
  }
}

// ── Filters ──────────────────────────────────────────────────────────────────

export interface Filters {
  kind: KindFilter
  q: string
  /** "YYYY-MM" or "". */
  month: string
  category: string
  owner: string
  interval: string
  endingSoon: boolean
}

export function isMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/** Same anchor as the dashboard: the last payment, else the day it was added. */
function dueAnchor(c: Contract): string | null {
  return c.recurringDate || c.createdAt?.slice(0, 10) || null
}

export function dueInMonth(c: Contract, month: string): string | null {
  const anchor = dueAnchor(c)
  return anchor ? dueDateInMonth(anchor, c.interval, month, c.endDate) : null
}

export function isEnded(c: Contract, today: string): boolean {
  return !!c.endDate && c.endDate < today
}

export const ENDING_WINDOW_DAYS = 30

export function isEndingSoon(c: Contract, today: string): boolean {
  return !!c.endDate && c.endDate >= today && c.endDate <= addDays(today, ENDING_WINDOW_DAYS)
}

export function filterContracts(list: Contract[], f: Filters, today: string): Contract[] {
  const q = f.q.trim().toLowerCase()
  return list.filter(
    (c) =>
      (f.kind === 'all' || c.kind === f.kind) &&
      (!q || c.name.toLowerCase().includes(q) || !!c.company?.toLowerCase().includes(q)) &&
      (!f.month || dueInMonth(c, f.month) !== null) &&
      (!f.category || c.category === f.category) &&
      (!f.owner || c.owner === f.owner) &&
      (!f.interval || c.interval === f.interval) &&
      (!f.endingSoon || isEndingSoon(c, today)),
  )
}

// ── Sorting and grouping ─────────────────────────────────────────────────────

export type SortKey = 'due' | 'name' | 'owner' | 'interval' | 'amount'
export interface Sort {
  key: SortKey
  dir: 'asc' | 'desc'
}

export interface Row {
  contract: Contract
  /** Date shown in the day column; null shows the interval instead. */
  due: string | null
}

export interface Group {
  id: 'month' | 'now' | 'later' | 'ended'
  title: string
  rows: Row[]
}

const INTERVAL_ORDER = Object.keys(INTERVAL_LABELS)

function compare(a: Row, b: Row, key: SortKey): number {
  const x = a.contract
  const y = b.contract
  switch (key) {
    case 'due':
      return (a.due ?? '9999').localeCompare(b.due ?? '9999')
    case 'name':
      return x.name.localeCompare(y.name, undefined, { sensitivity: 'base' })
    case 'owner':
      return (x.owner ?? '').localeCompare(y.owner ?? '', undefined, { sensitivity: 'base' })
    case 'interval':
      return INTERVAL_ORDER.indexOf(x.interval) - INTERVAL_ORDER.indexOf(y.interval)
    case 'amount':
      return x.amount - y.amount
  }
}

function sortRows(rows: Row[], sort: Sort | null): Row[] {
  const { key, dir } = sort ?? { key: 'due' as const, dir: 'asc' as const }
  const sign = dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => compare(a, b, key) * sign || compare(a, b, 'name'))
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export function groupContracts(
  list: Contract[],
  today: string,
  month: string,
  sort: Sort | null,
): Group[] {
  if (month) {
    const rows = list.map((contract) => ({ contract, due: dueInMonth(contract, month) }))
    return rows.length
      ? [{ id: 'month', title: `Due in ${monthLabel(month)}`, rows: sortRows(rows, sort) }]
      : []
  }
  const now: Row[] = []
  const later: Row[] = []
  const ended: Row[] = []
  for (const contract of list) {
    if (isEnded(contract, today)) {
      ended.push({ contract, due: null })
      continue
    }
    const anchor = dueAnchor(contract)
    const due = anchor ? nextDueDate(anchor, contract.interval, today, contract.endDate) : null
    if (due && due.slice(0, 7) === today.slice(0, 7)) now.push({ contract, due })
    else later.push({ contract, due })
  }
  const groups: Group[] = [
    { id: 'now', title: 'Due this month', rows: sortRows(now, sort) },
    { id: 'later', title: 'Later', rows: sortRows(later, sort) },
    { id: 'ended', title: 'Ended', rows: sortRows(ended, sort) },
  ]
  return groups.filter((g) => g.rows.length > 0)
}

// ── Review ───────────────────────────────────────────────────────────────────

/** Same factors as the backend's average mode. */
const MONTHLY_FACTORS: Record<RecurringInterval, number> = {
  daily: 30,
  weekly: 365 / 12 / 7,
  monthly: 1,
  quarterly: 1 / 3,
  'half-year': 1 / 6,
  yearly: 1 / 12,
}

export function monthlyAmount(c: Contract): number {
  return c.amount * MONTHLY_FACTORS[c.interval]
}

export function mostExpensive(list: Contract[], today: string, count = 3): Contract[] {
  return list
    .filter((c) => !isEnded(c, today))
    .sort((a, b) => monthlyAmount(b) - monthlyAmount(a))
    .slice(0, count)
}

export function endingSoon(list: Contract[], today: string): Contract[] {
  return list
    .filter((c) => isEndingSoon(c, today))
    .sort((a, b) => a.endDate!.localeCompare(b.endDate!))
}

export interface DuplicateSet {
  key: string
  subscriptions: Subscription[]
}

/** Subscriptions in the same bucket sharing a name, minus those marked "Not a duplicate". */
export function findDuplicates(list: Contract[]): DuplicateSet[] {
  const byName = new Map<string, Subscription[]>()
  for (const c of list) {
    const sub = c.subscription
    if (!sub || sub.ignore_duplicate) continue
    const key = `${sub.bucket_id}:${sub.name.toLowerCase().trim()}`
    byName.set(key, [...(byName.get(key) ?? []), sub])
  }
  return [...byName.entries()]
    .filter(([, subs]) => subs.length > 1)
    .map(([key, subscriptions]) => ({ key, subscriptions }))
}

// ── Copy helpers ─────────────────────────────────────────────────────────────

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

export function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(amount)
}

/** "Dec 3", with the year when it is not the current one. */
export function shortDate(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: iso.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
  })
}
