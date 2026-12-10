/**
 * E2E: Home ("the glance").
 *
 * Covers: the month sentence and total, changing the month by keyboard, choosing a
 * bucket in the switcher, links into Contracts, and the empty and error states.
 *
 * Seeds one bucket + one subscription via the API before each test,
 * then cleans up afterwards.
 */

import { test, expect } from '@playwright/test'

const API = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 8000}/api`

const monthName = (offset: number) => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + offset, 1).toLocaleDateString('en-US', {
    month: 'long',
  })
}

test.describe('Home', () => {
  let bucketId: string
  let bucketName: string

  test.beforeEach(async ({ request }) => {
    bucketName = `DashBucket-${Date.now()}`
    const bucketRes = await request.post(`${API}/buckets`, { data: { name: bucketName } })
    const bucket = (await bucketRes.json()) as { id: string }
    bucketId = bucket.id

    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    await request.post(`${API}/buckets/${bucketId}/subscriptions`, {
      data: {
        name: 'Acme Cloud',
        provider_name: 'Acme',
        recurring_interval: 'monthly',
        recurring_date: today,
        amount: 25.0,
        currency: 'EUR',
      },
    })
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`${API}/buckets/${bucketId}`).catch(() => {})
  })

  async function openScoped(page: import('@playwright/test').Page) {
    await page.addInitScript((id) => localStorage.setItem('bucketScope', id), bucketId)
    await page.goto('/')
  }

  const headline = (page: import('@playwright/test').Page) =>
    page.locator('#month-summary-title')

  test('shows the month total as a sentence', async ({ page }) => {
    await openScoped(page)
    await expect(headline(page)).toContainText(/You’ll pay\s+25,00\s€\s+in/, { timeout: 10000 })
    await expect(headline(page)).toContainText(monthName(0))
    await expect(page.getByText('That’s what you usually pay.')).toBeVisible()
    await expect(page.getByRole('img', { name: /25,00/ })).toBeVisible()
  })

  test('can change the month by keyboard', async ({ page }) => {
    await openScoped(page)
    await expect(headline(page)).toContainText(monthName(0), { timeout: 10000 })

    await page.getByRole('button', { name: 'Next month' }).focus()
    await page.keyboard.press('Enter')
    await expect(headline(page)).toContainText(monthName(1))

    await page.getByRole('button', { name: 'Previous month' }).focus()
    await page.keyboard.press('Enter')
    await expect(headline(page)).toContainText(monthName(0))

    const trigger = page.getByRole('button', { name: /, choose month$/ })
    await trigger.focus()
    await page.keyboard.press('Enter')
    const picker = page.getByRole('dialog', { name: 'Choose month' })
    await expect(picker.locator('[aria-pressed="true"]')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(picker).toHaveCount(0)
    await expect(trigger).toBeFocused()

    const year = page.getByRole('group', { name: /^Months of/ })
    const january = year.getByRole('button', { name: /^January/ })
    await january.focus()
    await page.keyboard.press('Enter')
    await expect(january).toHaveAttribute('aria-pressed', 'true')
    await expect(headline(page)).toContainText('January')
  })

  test('can select a bucket in the bucket switcher', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('bucketScope', 'all'))
    await page.goto('/')
    const switcher = page.getByRole('button', { name: /^Bucket:/ })
    await expect(switcher).toContainText(/all buckets/i)
    await switcher.click()
    await page.getByRole('menuitemradio', { name: bucketName }).click()
    await expect(switcher).toContainText(bucketName)
    await expect(headline(page)).toContainText(/25,00/)
  })

  test('opens the contract and links to the month in Contracts', async ({ page }) => {
    await openScoped(page)
    const list = page.getByRole('region', { name: 'Coming up' })
    const row = list.getByRole('button', { name: 'Acme Cloud', exact: true })
    await row.click()
    const sheet = page.getByRole('dialog', { name: 'Edit contract' })
    await expect(sheet.getByLabel('Amount')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(row).toBeFocused()

    await row.press('Enter')
    await sheet.getByLabel('Amount').fill('30')
    await sheet.getByRole('button', { name: /save changes/i }).click()
    await expect(sheet).toHaveCount(0)
    await expect(headline(page)).toContainText(/30,00/)
    await expect(row).toBeFocused()

    await expect(list.getByRole('link', { name: 'See all 1' })).toHaveAttribute(
      'href',
      new RegExp(`^/contracts\\?month=\\d{4}-\\d{2}&bucket=${bucketId}$`),
    )
  })

  test('an empty bucket offers to add a contract', async ({ page, request }) => {
    const empty = (await (
      await request.post(`${API}/buckets`, { data: { name: `Empty-${Date.now()}` } })
    ).json()) as { id: string }
    try {
      await page.addInitScript((id) => localStorage.setItem('bucketScope', id), empty.id)
      await page.goto('/')
      await page.getByRole('button', { name: 'Add your first contract' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
    } finally {
      await request.delete(`${API}/buckets/${empty.id}`).catch(() => {})
    }
  })

  test('a failed load shows an error with retry', async ({ page }) => {
    await page.route('**/api/dashboard?**', (route) => route.fulfill({ status: 500, body: '{}' }))
    await openScoped(page)
    await expect(page.getByText(/Couldn’t load this month’s spending/)).toBeVisible({
      timeout: 15000,
    })
    await expect(page.getByText(/Nothing is due|No contracts/)).toHaveCount(0)
    await page.unroute('**/api/dashboard?**')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(headline(page)).toContainText(/25,00/)
  })
})
