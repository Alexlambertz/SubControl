import { describe, it, expect } from 'vitest'
import { dueDateInMonth, nextDueDate } from './dueDate'

describe('dueDateInMonth', () => {
  it('returns the anchor itself when it falls in the month', () => {
    expect(dueDateInMonth('2026-12-03', 'yearly', '2026-12')).toBe('2026-12-03')
  })

  it('steps forward from the last payment', () => {
    expect(dueDateInMonth('2026-01-15', 'monthly', '2026-12')).toBe('2026-12-15')
    expect(dueDateInMonth('2026-03-10', 'quarterly', '2026-12')).toBe('2026-12-10')
    expect(dueDateInMonth('2026-03-10', 'quarterly', '2026-11')).toBeNull()
    expect(dueDateInMonth('2025-12-12', 'yearly', '2026-12')).toBe('2026-12-12')
    expect(dueDateInMonth('2026-06-01', 'half-year', '2026-12')).toBe('2026-12-01')
  })

  it('gives the first occurrence for daily and weekly intervals', () => {
    expect(dueDateInMonth('2026-01-15', 'daily', '2026-12')).toBe('2026-12-01')
    expect(dueDateInMonth('2026-11-26', 'weekly', '2026-12')).toBe('2026-12-03')
  })

  it('never looks backwards from a future anchor', () => {
    expect(dueDateInMonth('2027-02-10', 'monthly', '2026-12')).toBeNull()
  })

  it('clamps to the end of a short month', () => {
    expect(dueDateInMonth('2026-01-31', 'monthly', '2026-02')).toBe('2026-02-28')
    expect(dueDateInMonth('2028-01-31', 'monthly', '2028-02')).toBe('2028-02-29')
    expect(dueDateInMonth('2026-03-31', 'monthly', '2026-04')).toBe('2026-04-30')
    expect(dueDateInMonth('2024-02-29', 'yearly', '2025-02')).toBe('2025-02-28')
  })

  it('keeps the clamped day for later months, like the backend', () => {
    expect(dueDateInMonth('2026-01-31', 'monthly', '2026-03')).toBe('2026-03-28')
    expect(dueDateInMonth('2025-11-30', 'quarterly', '2026-05')).toBe('2026-05-28')
  })

  it('treats the end date as inclusive', () => {
    expect(dueDateInMonth('2026-11-15', 'monthly', '2026-12', '2026-12-15')).toBe('2026-12-15')
    expect(dueDateInMonth('2026-11-15', 'monthly', '2026-12', '2026-12-14')).toBeNull()
    expect(dueDateInMonth('2026-12-15', 'monthly', '2026-12', '2026-12-01')).toBeNull()
  })

  it('accepts a created_at timestamp as anchor', () => {
    expect(dueDateInMonth('2026-10-05 09:30:00', 'monthly', '2026-12')).toBe('2026-12-05')
  })
})

describe('nextDueDate', () => {
  it('is today or later', () => {
    expect(nextDueDate('2026-11-10', 'monthly', '2026-12-10')).toBe('2026-12-10')
    expect(nextDueDate('2026-11-09', 'monthly', '2026-12-10')).toBe('2027-01-09')
    expect(nextDueDate('2026-12-03', 'weekly', '2026-12-11')).toBe('2026-12-17')
  })

  it('uses a future last-payment date as it stands', () => {
    expect(nextDueDate('2027-03-01', 'monthly', '2026-12-10')).toBe('2027-03-01')
  })

  it('is null when billing ends first', () => {
    expect(nextDueDate('2026-11-09', 'monthly', '2026-12-10', '2026-12-31')).toBeNull()
  })
})
