/**
 * E2E: CSV import flow.
 *
 * Covers: upload valid CSV → subscriptions imported,
 *         CSV with all-bad rows → error message stays visible.
 *
 * NOTES:
 * - Selecting a file stages it with a preview; the user then clicks
 *   "Import N rows".
 * - The panel always stays open and shows the result, including every
 *   failed row; the list behind it refreshes.
 */

import { test, expect } from '@playwright/test'
import path from 'path'
import fs from 'fs'
import os from 'os'

const API = 'http://127.0.0.1:8000/api'

test.describe('CSV Import', () => {
  let bucketId: string

  test.beforeEach(async ({ request, page }) => {
    const res = await request.post(`${API}/buckets`, {
      data: { name: `ImportBucket-${Date.now()}` },
    })
    const bucket = await res.json() as { id: string }
    bucketId = bucket.id

    await page.goto(`/buckets/${bucketId}/subscriptions`)
    await expect(
      page.getByRole('button', { name: /add subscription/i })
    ).toBeVisible({ timeout: 10000 })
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
      // Open the CSV import panel
      await page.getByRole('button', { name: /import csv/i }).first().click()
      // Selecting the file starts the upload immediately (no separate Upload button)
      await page.setInputFiles('input[type="file"]', tmpFile)

      // The file is staged with a preview; importing is an explicit step
      await page.getByRole('button', { name: /^import 2 rows$/i }).click()
      // The panel stays open with the result; the list refreshes behind it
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
      await page.getByRole('button', { name: /import csv/i }).first().click()
      await page.setInputFiles('input[type="file"]', tmpFile)
      await page.getByRole('button', { name: /^import 2 rows$/i }).click()

      // Panel stays open and lists every row that was not imported
      await expect(page.getByText(/2 rows not imported/i)).toBeVisible({ timeout: 10000 })
    } finally {
      fs.unlinkSync(tmpFile)
    }
  })
})
