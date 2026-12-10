/**
 * Due-date arithmetic on ISO "YYYY-MM-DD" strings, mirroring due_date_in_month in
 * backend/services/dashboard.py so the list and the dashboard agree on what is due.
 */

import type { RecurringInterval } from '../../types'

const DAY_STEPS: Partial<Record<RecurringInterval, number>> = { daily: 1, weekly: 7 }
const MONTH_STEPS: Partial<Record<RecurringInterval, number>> = {
  monthly: 1,
  quarterly: 3,
  'half-year': 6,
  yearly: 12,
}
const DAY_MS = 86_400_000

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number)
  return [y, m, d]
}

function toIso(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10)
}

function utc(iso: string): number {
  const [y, m, d] = parts(iso)
  return Date.UTC(y, m - 1, d)
}

export function addDays(iso: string, days: number): string {
  return toIso(utc(iso) + days * DAY_MS)
}

/** Adds months, clamping to the last day of a shorter month (like relativedelta). */
function addMonths(iso: string, months: number): string {
  const [y, m, d] = parts(iso)
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate()
  return toIso(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)))
}

/** Smallest anchor + n × interval (n >= 1) that is on or after target. */
function stepForward(anchor: string, interval: RecurringInterval, target: string): string {
  const dayStep = DAY_STEPS[interval]
  if (dayStep) {
    const diff = Math.round((utc(target) - utc(anchor)) / DAY_MS)
    return addDays(anchor, Math.max(1, Math.ceil(diff / dayStep)) * dayStep)
  }
  const step = MONTH_STEPS[interval] ?? 1
  const [ay, am, ad] = parts(anchor)
  let due: string
  if (ad >= 29) {
    // Once clamped by a short month the day stays clamped, so walk step by step.
    due = addMonths(anchor, step)
  } else {
    const [ty, tm] = parts(target)
    const monthDiff = (ty - ay) * 12 + (tm - am)
    due = addMonths(anchor, Math.max(1, Math.ceil(monthDiff / step)) * step)
  }
  while (due < target) due = addMonths(due, step)
  return due
}

/**
 * The payment date inside the month "YYYY-MM", or null. `anchor` is the last
 * payment date; a payment on `endDate` still counts.
 */
export function dueDateInMonth(
  anchor: string,
  interval: RecurringInterval,
  month: string,
  endDate?: string | null,
): string | null {
  const start = `${month}-01`
  let due = anchor.slice(0, 10)
  if (due.slice(0, 7) !== month) {
    due = stepForward(due, interval, start)
    if (due.slice(0, 7) !== month) return null
  }
  if (endDate && due > endDate) return null
  return due
}

/** The first payment on or after `today`, or null when billing ends before it. */
export function nextDueDate(
  anchor: string,
  interval: RecurringInterval,
  today: string,
  endDate?: string | null,
): string | null {
  const last = anchor.slice(0, 10)
  const due = last >= today ? last : stepForward(last, interval, today)
  if (endDate && due > endDate) return null
  return due
}

/** Calendar date in the user's local timezone. */
export function todayIso(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
