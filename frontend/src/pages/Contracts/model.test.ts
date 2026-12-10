import { describe, it, expect } from 'vitest'
import type { Subscription } from '../../types'
import {
  endingSoon,
  filterContracts,
  findDuplicates,
  fromSubscription,
  groupContracts,
  mostExpensive,
  type Filters,
} from './model'

const TODAY = '2026-12-10'
const NONE: Filters = { kind: 'all', q: '', month: '', category: '', owner: '', interval: '', endingSoon: false }

function contract(id: string, patch: Partial<Subscription> = {}) {
  return fromSubscription({
    id,
    bucket_id: 'b1',
    name: id,
    provider_name: 'Acme',
    recurring_interval: 'monthly',
    recurring_date: '2026-11-20',
    end_date: null,
    amount: 10,
    currency: 'EUR',
    image_url: null,
    category_name: null,
    owner_name: null,
    ignore_duplicate: false,
    created_at: '2026-01-01 10:00:00',
    updated_at: '2026-01-01 10:00:00',
    attachments: [],
    ...patch,
  })
}

describe('contract list model', () => {
  it('groups into due this month, later and ended', () => {
    const groups = groupContracts(
      [
        contract('soon'),
        contract('later', { recurring_date: '2026-12-02' }),
        contract('gone', { end_date: '2026-12-01' }),
      ],
      TODAY,
      '',
      null,
    )
    expect(groups.map((g) => [g.id, g.rows.map((r) => r.contract.id)])).toEqual([
      ['now', ['soon']],
      ['later', ['later']],
      ['ended', ['gone']],
    ])
  })

  it('anchors an undated contract on the day it was added, in groups and in the month filter', () => {
    const undated = contract('undated', { recurring_date: null, created_at: '2026-11-20 10:00:00' })
    const [group] = groupContracts([undated], TODAY, '', null)
    expect(group.id).toBe('now')
    expect(group.rows[0].due).toBe('2026-12-20')
    expect(groupContracts([undated], TODAY, '2026-12', null)[0].rows[0].due).toBe('2026-12-20')
    expect(filterContracts([undated], { ...NONE, month: '2026-12' }, TODAY)).toHaveLength(1)
  })

  it('filters by month, text and ending soon', () => {
    const list = [
      contract('yearly', { recurring_interval: 'yearly', recurring_date: '2026-03-01' }),
      contract('monthly', { end_date: '2026-12-31', provider_name: 'Netflix' }),
    ]
    const ids = (f: Partial<Filters>) => filterContracts(list, { ...NONE, ...f }, TODAY).map((c) => c.id)
    expect(ids({ month: '2026-12' })).toEqual(['monthly'])
    expect(ids({ q: 'netf' })).toEqual(['monthly'])
    expect(ids({ endingSoon: true })).toEqual(['monthly'])
    expect(ids({ kind: 'insurance' })).toEqual([])
    expect(endingSoon(list, TODAY).map((c) => c.id)).toEqual(['monthly'])
  })

  it('finds duplicates per bucket and respects "Not a duplicate"', () => {
    const groups = findDuplicates([
      contract('1', { name: 'Netflix' }),
      contract('2', { name: ' netflix ' }),
      contract('3', { name: 'Netflix', bucket_id: 'b2' }),
      contract('4', { name: 'Netflix', ignore_duplicate: true }),
    ])
    expect(groups.map((g) => g.subscriptions.map((s) => s.id))).toEqual([['1', '2']])
  })

  it('ranks the most expensive by monthly equivalent', () => {
    const list = [
      contract('yearly', { recurring_interval: 'yearly', amount: 120 }),
      contract('monthly', { amount: 20 }),
      contract('ended', { amount: 999, end_date: '2026-01-01' }),
    ]
    expect(mostExpensive(list, TODAY).map((c) => c.id)).toEqual(['monthly', 'yearly'])
  })
})
