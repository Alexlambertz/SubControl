/**
 * E2E: CSV import flow at /import?tab=csv.
 *
 * Covers: stage a valid CSV, import it → the names appear in /contracts,
 *         CSV with all-bad rows → every failed row stays listed.
 *
 * NOTES:
 * - Choosing a file stages it with a preview; the user then clicks
 *   "Import N rows".
 * - The panel stays open and shows the result, including every failed row.
 * - The scope is set to "All buckets" so the Bucket select is shown inline.
 */

import { test, expect, type Page } from '@playwright/test'
import path from 'path'
import fs from 'fs'
import os from 'os'

const API = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 8000}/api`

async function openCsvImport(page: Page, bucketId: string) {
  await page.goto('/')
  await page.evaluate(() => localStorage.setItem('bucketScope', 'all'))
  await page.goto('/import?tab=csv')
  await page.getByRole('combobox', { name: 'Bucket', exact: true }).selectOption(bucketId)
  await expect(page.getByLabel(/choose a csv file to import/i)).toBeAttached({ timeout: 10000 })
}

test.describe('CSV Import', () => {
  let bucketId: string

  test.beforeEach(async ({ request }) => {
    const res = await request.post(`${API}/buckets`, {
      data: { name: `ImportBucket-${Date.now()}` },
    })
    const bucket = await res.json() as { id: string }
    bucketId = bucket.id
  })

  test.afterEach(async ({ request }) => {
    await request.delete(`${API}/buckets/${bucketId}`).catch(() => {})
  })

  test('imports subscriptions from a valid CSV', async ({ page }) => {
    const csvContent = [
      'name,provider,recurring_interval,amount,currency',
      'Adobe CC,Adobe,monthly,54.99,EUR',
      'GitHub Pro,GitHub,monthly,4.00,USD',
    ].join('\n')

    const tmpFile = path.join(os.tmpdir(), `subcontrol_ok_${Date.now()}.csv`)
    fs.writeFileSync(tmpFile, csvContent)

    try {
      await openCsvImport(page, bucketId)
      // Selecting the file stages it with a preview; importing is an explicit step
      await page.setInputFiles('input[type="file"]', tmpFile)
      await page.getByRole('button', { name: /^import 2 rows$/i }).click()
      await expect(page.getByText(/^2 imported$/)).toBeVisible({ timeout: 10000 })

      // The imported names show up on the contracts list for that bucket
      await page.goto(`/contracts?bucket=${bucketId}`)
      await expect(page.getByText('Adobe CC')).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('GitHub Pro')).toBeVisible()
    } finally {
      fs.unlinkSync(tmpFile)
    }
  })

  test('shows per-row errors for invalid CSV rows', async ({ page }) => {
    // All rows have no name → imported === 0 → panel stays open showing errors
    const csvContent = [
      'name,provider,recurring_interval,amount,currency',
      ',BadProvider1,monthly,5.00,EUR',
      ',BadProvider2,monthly,3.00,EUR',
    ].join('\n')

    const tmpFile = path.join(os.tmpdir(), `subcontrol_err_${Date.now()}.csv`)
    fs.writeFileSync(tmpFile, csvContent)

    try {
      await openCsvImport(page, bucketId)
      await page.setInputFiles('input[type="file"]', tmpFile)
      await page.getByRole('button', { name: /^import 2 rows$/i }).click()

      // Panel stays open and lists every row that was not imported
      await expect(page.getByText(/2 rows not imported/i)).toBeVisible({ timeout: 10000 })
      await expect(page.getByText('Data row 1')).toBeVisible()
      await expect(page.getByText('Data row 2')).toBeVisible()
    } finally {
      fs.unlinkSync(tmpFile)
    }
  })
})
