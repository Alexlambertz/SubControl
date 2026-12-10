/**
 * E2E: Contract management flows on /contracts.
 *
 * Covers: empty state, add via UI, edit, delete, kind filter and bulk delete
 * with rows hidden by a filter.
 *
 * Each test gets a fresh bucket (created via API, cleaned up after).
 */

import { test, expect, type APIRequestContext } from '@playwright/test'

const API = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 8000}/api`

async function seed(request: APIRequestContext, bucketId: string, name: string, amount = 9.99) {
  const res = await request.post(`${API}/buckets/${bucketId}/subscriptions`, {
    data: { name, provider_name: 'TestCo', recurring_interval: 'monthly', amount, currency: 'EUR' },
  })
  expect(res.ok()).toBe(true)
}

test.describe('Contract management', () => {
  let bucketId: string

  test.beforeEach(async ({ request, page }) => {
    const res = await request.post(`${API}/buckets`, {
      data: { name: `SubBucket-${Date.now()}` },
    })
    const bucket = await res.json() as { id: string }
    bucketId = bucket.id
    await page.goto(`/contracts?bucket=${bucketId}`)
    // Wait for the page to finish loading
    await expect(page.getByText(/no contracts in .* yet/i)).toBeVisible({ timeout: 10000 })
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`${API}/buckets/${bucketId}`).catch(() => {})
  })

  test('shows empty state when no contracts exist', async ({ page }) => {
    await expect(page.getByText(/no contracts in SubBucket-\d+ yet/i)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add your first contract' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Import from a file' })).toBeVisible()
  })

  test('adds a new subscription via the form', async ({ page }) => {
    await page.getByRole('button', { name: 'Add contract', exact: true }).click()
    await page.getByRole('button', { name: 'Type it in' }).click()

    // Fill in the required fields
    const form = page.getByRole('dialog', { name: 'Add contract' })
    await form.getByLabel('Name').fill('My Test Sub')
    await form.getByLabel('Company').fill('Test Provider')
    await form.getByLabel('Amount').fill('14.99')
    // Submit the form
    await form.getByRole('button', { name: 'Add contract', exact: true }).click()

    await expect(page.getByRole('button', { name: 'My Test Sub', exact: true })).toBeVisible()
  })

  test('edits a subscription', async ({ page, request }) => {
    await seed(request, bucketId, 'EditMe')
    await page.reload()

    // The whole row opens the contract
    await page.getByRole('button', { name: 'EditMe', exact: true }).click()
    const form = page.getByRole('dialog', { name: 'Edit contract' })
    const amountInput = form.getByLabel('Amount')
    await amountInput.clear()
    await amountInput.fill('19.99')
    await form.getByRole('button', { name: /save changes/i }).click()

    await expect(page.getByRole('table').getByText(/19,99/)).toBeVisible()
  })

  test('deletes a subscription', async ({ page, request }) => {
    await seed(request, bucketId, 'DeleteMe', 5)
    await page.reload()
    const row = page.getByRole('button', { name: 'DeleteMe', exact: true })
    await expect(row).toBeVisible()

    await page.getByRole('button', { name: 'Actions for DeleteMe' }).click()
    await page.getByRole('menuitem', { name: 'Delete' }).click()
    // Confirm in the dialog
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete DeleteMe' }).click()

    await expect(row).toHaveCount(0)
    await expect(page.getByText(/no contracts in .* yet/i)).toBeVisible()
  })

  test('filters by kind and keeps the choice in the URL', async ({ page, request }) => {
    await seed(request, bucketId, 'Streaming')
    await request.post(`${API}/buckets/${bucketId}/insurances`, {
      data: { name: 'Liability', insurer: 'Allianz', recurring_interval: 'yearly', amount: 84, currency: 'EUR' },
    })
    await page.reload()
    await expect(page.getByRole('button', { name: 'Streaming', exact: true })).toBeVisible()

    await page.getByRole('group', { name: 'Kind of contract' }).getByRole('button', { name: 'Insurance' }).click()
    await expect(page).toHaveURL(/kind=insurance/)
    await expect(page.getByRole('button', { name: 'Liability', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Streaming', exact: true })).toHaveCount(0)
  })

  test('bulk delete never touches rows hidden by a filter', async ({ page, request }) => {
    await seed(request, bucketId, 'Keep Me')
    await seed(request, bucketId, 'Remove Me')
    await page.reload()

    await page.getByRole('button', { name: 'Select', exact: true }).click()
    await page.getByRole('checkbox', { name: 'Select all visible' }).check()
    await page.getByRole('searchbox', { name: 'Filter this list' }).fill('Remove')
    const bar = page.getByRole('region', { name: 'Selected contracts' })
    await expect(bar.getByText('1 selected (1 hidden by filters)')).toBeVisible()

    await bar.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete 1' }).click()
    await expect(page.getByText('Deleted Remove Me.')).toBeVisible()

    const left = (await (await request.get(`${API}/buckets/${bucketId}/subscriptions`)).json()) as { name: string }[]
    expect(left.map((s) => s.name)).toEqual(['Keep Me'])
  })
})
