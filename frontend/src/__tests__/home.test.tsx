/**
 * Home screen: the summary card, and what the page shows for data, filters and failures.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from '../pages/Dashboard'
import MonthSummary from '../components/MonthSummary'
import { currentMonth } from '../components/MonthPicker'
import { dashboardApi } from '../api/dashboard'
import { bucketsApi } from '../api/buckets'
import type { SubscriptionSummaryItem } from '../types'

const month = currentMonth()
const today = `${month}-${String(new Date().getDate()).padStart(2, '0')}`

function item(name: string, due: string, category = 'Streaming'): SubscriptionSummaryItem {
  return {
    id: name,
    bucket_id: 'b1',
    due_date: due,
    name,
    monthly_amount: 10,
    currency: 'EUR',
    category,
    image_url: null,
    owner_name: null,
    kind: 'subscription',
    recurring_interval: 'monthly',
    is_baseline: true,
  }
}

function mockData(items: SubscriptionSummaryItem[], contracts = items.length) {
  const total = items.length * 10
  const categories = [...new Set(items.map((i) => i.category))]
  vi.spyOn(bucketsApi, 'list').mockResolvedValue([
    { id: 'b1', name: 'Household', created_at: '2026-01-01', subscription_count: contracts, insurance_count: 0 },
  ])
  vi.spyOn(dashboardApi, 'getSummary').mockResolvedValue({
    total_monthly: total,
    subscriptions: items,
    by_category: categories.map((c) => ({
      category: c,
      total: items.filter((i) => i.category === c).length * 10,
    })),
  })
  vi.spyOn(dashboardApi, 'getYearlySummary').mockResolvedValue({
    year: Number(month.slice(0, 4)),
    months: [],
  })
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('MonthSummary', () => {
  it('gives the track a full text alternative and a legend', () => {
    render(<MonthSummary month="2026-12" total={412.3} usual={287} today={new Date(2026, 11, 1)} />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/December: 412,30.€\. Usual: 287,00.€\./)
    expect(screen.getByText(/Extra this month/)).toBeTruthy()
    expect(screen.getByTestId('usual-tick')).toBeTruthy()
  })

  it('names the difference for the month shown, above or below usual', () => {
    const today = new Date(2026, 11, 1)
    const { rerender } = render(<MonthSummary month="2027-01" total={300} usual={287} today={today} />)
    expect(screen.getByText(/Extra in January/)).toBeTruthy()
    rerender(<MonthSummary month="2026-12" total={200} usual={287} today={today} />)
    expect(screen.queryByText(/Extra/)).toBeNull()
    expect(screen.getByText(/^This month/)).toBeTruthy()
  })

  it('draws no track when there is nothing to compare', () => {
    render(<MonthSummary month="2026-12" total={0} usual={0} />)
    expect(screen.queryByRole('img')).toBeNull()
  })
})

describe('Home', () => {
  it('lists at most five upcoming charges and links to the whole month', async () => {
    mockData(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => item(n, today)))
    renderPage()
    const list = await screen.findByRole('region', { name: 'Coming up' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
    expect(within(list).getByRole('link', { name: 'See all 7' }).getAttribute('href')).toBe(
      `/contracts?month=${month}&bucket=b1`,
    )
    expect(within(within(list).getAllByRole('listitem')[0]).getByRole('button', { name: 'A' })).toBeTruthy()
  })

  it('shows the owner next to the category', async () => {
    mockData([{ ...item('Netflix', today), owner_name: 'Lea' }])
    renderPage()
    const list = await screen.findByRole('region', { name: 'Coming up' })
    expect(within(list).getByText('Lea')).toBeTruthy()
    expect(within(list).getByText('Streaming')).toBeTruthy()
  })

  it('filters the list by category and can clear the filter', async () => {
    mockData([item('Netflix', today), item('Internet', today, 'Telecom')])
    renderPage()
    const where = await screen.findByRole('region', { name: 'Where it goes' })
    fireEvent.click(within(where).getByRole('button', { name: /Telecom/ }))
    expect(screen.queryByText('Netflix')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear category filter: Telecom' }))
    expect(screen.getByText('Netflix')).toBeTruthy()
  })

  it('offers one action when the scope has no contracts', async () => {
    mockData([], 0)
    renderPage()
    expect(await screen.findByRole('button', { name: 'Add your first contract' })).toBeTruthy()
    expect(screen.queryByText(/Nothing is due/)).toBeNull()
  })

  it('shows an error with retry, never empty or zero copy', async () => {
    mockData([], 0)
    vi.spyOn(dashboardApi, 'getSummary').mockRejectedValue(new Error('down'))
    renderPage()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Couldn’t load this month’s spending/)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.queryByText(/Nothing is due|No contracts|0,00/)).toBeNull()
  })
})
