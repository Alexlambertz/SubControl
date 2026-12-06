/**
 * E2E: keyboard / focus behaviour of the shared Modal and the mobile drawer.
 */

import { test, expect } from '@playwright/test'
const API = 'http://127.0.0.1:8000/api'

test('modal focus handling, dirty-discard guard and mobile drawer', async ({ page, request }) => {
  const b = (await (await request.post(`${API}/buckets`, { data: { name: `A11y-${Date.now()}` } })).json()) as { id: string }
  try {
    await page.goto(`/buckets/${b.id}/subscriptions`)
    const add = page.getByRole('button', { name: /add subscription/i })
    await add.click()
    const dlg = page.getByRole('dialog')
    await expect(dlg).toBeVisible()
    // focus lands inside the dialog, on Name
    await expect(page.locator('input:focus')).toBeVisible()
    // Tab many times: focus never leaves the dialog
    for (let i = 0; i < 25; i++) await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
    // empty submit -> inline errors, focus on first invalid
    await page.getByRole('button', { name: /^add$/i }).click()
    await expect(dlg.locator('[aria-invalid="true"]').first()).toBeFocused()
    // pristine-less: type then Escape asks to discard
    await dlg.getByPlaceholder(/netflix premium/i).fill('Draft')
    let asked = false
    page.once('dialog', (d) => { asked = true; void d.dismiss() })
    await page.keyboard.press('Escape')
    await expect(dlg).toBeVisible()
    expect(asked).toBe(true)
    page.once('dialog', (d) => void d.accept())
    await page.keyboard.press('Escape')
    await expect(dlg).toHaveCount(0)
    await expect(add).toBeFocused()

    // mobile drawer
    await page.setViewportSize({ width: 375, height: 700 })
    await page.goto('/')
    const nav = page.locator('#app-sidebar')
    await expect(nav.getByRole('link', { name: 'Settings' })).toBeHidden()
    await page.getByRole('button', { name: /menu/i }).click()
    await expect(nav.getByRole('link', { name: 'Settings' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(nav.getByRole('link', { name: 'Settings' })).toBeHidden()
  } finally {
    await request.delete(`${API}/buckets/${b.id}`).catch(() => {})
  }
})
