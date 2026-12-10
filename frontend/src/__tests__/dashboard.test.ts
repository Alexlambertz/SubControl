/**
 * Unit tests for the Home logic (month sentence, track geometry, month maths) and
 * the monthly conversion utility that mirrors the backend.
 */

import { describe, it, expect } from 'vitest'
import { monthPhrase } from '../components/MonthSummary'
import { trackGeometry } from '../components/Track'
import { currentMonth, formatMonth, shiftMonth } from '../components/MonthPicker'

// Conversion factors (must stay in sync with backend/services/dashboard.py)
const FACTORS: Record<string, number> = {
  daily: 30.0,
  weekly: 365.0 / 12.0 / 7.0,
  monthly: 1.0,
  quarterly: 1.0 / 3.0,
  'half-year': 1.0 / 6.0,
  yearly: 1.0 / 12.0,
}

function toMonthlyAverage(amount: number, interval: string): number {
  return amount * (FACTORS[interval] ?? 1.0)
}

describe('toMonthlyAverage', () => {
  it('monthly is unchanged', () => {
    expect(toMonthlyAverage(10, 'monthly')).toBeCloseTo(10)
  })

  it('daily × 30', () => {
    expect(toMonthlyAverage(1, 'daily')).toBeCloseTo(30)
  })

  it('weekly × 4.33', () => {
    expect(toMonthlyAverage(10, 'weekly')).toBeCloseTo(43.33, 0)
  })

  it('quarterly ÷ 3', () => {
    expect(toMonthlyAverage(30, 'quarterly')).toBeCloseTo(10)
  })

  it('half-year ÷ 6', () => {
    expect(toMonthlyAverage(60, 'half-year')).toBeCloseTo(10)
  })

  it('yearly ÷ 12', () => {
    expect(toMonthlyAverage(120, 'yearly')).toBeCloseTo(10)
  })
})

const TODAY = new Date(2026, 11, 10)
// Intl separates amount and symbol with a no-break space.
const plain = (s: string | null) => s?.replace(/\u00a0/g, ' ') ?? null

describe('monthPhrase', () => {
  const phrase = (month: string, total: number, usual: number) =>
    monthPhrase(month, total, usual, TODAY)

  it('says what you will pay this month and how much more than usual', () => {
    const p = phrase('2026-12', 412.3, 287)
    expect(`${p.lead} … ${p.when}`).toBe('You’ll pay … in December')
    expect(plain(p.comparison)).toBe('That’s 125,30 € more than usual.')
  })

  it('says less than usual', () => {
    expect(plain(phrase('2026-12', 249, 287).comparison)).toBe('That’s 38,00 € less than usual.')
  })

  it('treats a sub-cent difference as usual', () => {
    expect(phrase('2026-12', 287.001, 287).comparison).toBe('That’s what you usually pay.')
  })

  it('uses the past tense for past months', () => {
    const p = phrase('2026-11', 300, 287)
    expect(p.lead).toBe('You paid')
    expect(plain(p.comparison)).toBe('That was 13,00 € more than usual.')
    expect(phrase('2026-11', 287, 287).comparison).toBe('That was a usual month.')
  })

  it('names the year when it is not this year', () => {
    const p = phrase('2027-01', 10, 10)
    expect(p.lead).toBe('You’ll pay')
    expect(p.when).toBe('in January 2027')
  })

  it('has no total sentence when nothing is due', () => {
    const p = phrase('2026-12', 0, 287)
    expect(p.lead).toBeNull()
    expect(p.nothing).toBe('Nothing is due in December.')
    expect(plain(p.comparison)).toBe('You usually pay 287,00 € a month.')
    expect(phrase('2026-10', 0, 0).nothing).toBe('Nothing was due in October.')
    expect(phrase('2026-10', 0, 0).comparison).toBeNull()
  })

  it('skips the comparison when there is no usual amount', () => {
    expect(phrase('2026-12', 50, 0).comparison).toBeNull()
  })
})

describe('trackGeometry', () => {
  it('puts the usual tick inside the fill when the month is above usual', () => {
    const g = trackGeometry(400, 300)
    expect(g).toEqual({ fillPct: 100, basePct: 75, usualPct: 75 })
  })

  it('puts the tick at the end when the month is below usual', () => {
    expect(trackGeometry(150, 300)).toEqual({ fillPct: 50, basePct: 50, usualPct: 100 })
  })

  it('handles zero totals and zero usual without NaN', () => {
    expect(trackGeometry(0, 300)).toEqual({ fillPct: 0, basePct: 0, usualPct: 100 })
    expect(trackGeometry(300, 0)).toEqual({ fillPct: 100, basePct: 100, usualPct: null })
    expect(trackGeometry(0, 0)).toEqual({ fillPct: 0, basePct: 0, usualPct: null })
  })
})

describe('month helpers', () => {
  it('shifts across year boundaries', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })

  it('formats the current month', () => {
    expect(currentMonth(TODAY)).toBe('2026-12')
    expect(formatMonth('2026-12', 'long')).toBe('December 2026')
    expect(formatMonth('2026-12', 'short')).toBe('Dec 2026')
  })
})
