/**
 * E2E: keyboard / focus behaviour of the shared Modal and the app shell (bottom bar, rail, menus).
 */

import { test, expect } from '@playwright/test'
const API = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 8000}/api`

test('modal focus handling and dirty-discard guard', async ({ page, request }) => {
  const b = (await (await request.post(`${API}/buckets`, { data: { name: `A11y-${Date.now()}` } })).json()) as { id: string }
  try {
    await page.goto(`/contracts?bucket=${b.id}`)
    const add = page.getByRole('button', { name: 'Add contract', exact: true })
    await add.click()
    await page.getByRole('dialog').getByRole('button', { name: /type it in/i }).click()
    const dlg = page.getByRole('dialog', { name: 'Add contract' })
    await expect(dlg.getByLabel('Name', { exact: true })).toBeVisible()
    // focus lands inside the dialog, on Name
    await expect(page.locator('input:focus')).toBeVisible()
    // Tab many times: focus never leaves the dialog
    for (let i = 0; i < 25; i++) await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
    // empty submit -> inline errors, focus on first invalid
    await dlg.getByRole('button', { name: 'Add contract', exact: true }).click()
    await expect(dlg.locator('[aria-invalid="true"]').first()).toBeFocused()
    // pristine-less: type then Escape asks to discard
    await dlg.getByLabel('Name', { exact: true }).fill('Draft')
    let asked = false
    page.once('dialog', (d) => { asked = true; void d.dismiss() })
    await page.keyboard.press('Escape')
    await expect(dlg).toBeVisible()
    expect(asked).toBe(true)
    page.once('dialog', (d) => void d.accept())
    await page.keyboard.press('Escape')
    await expect(dlg).toHaveCount(0)
    await expect(add).toBeFocused()
  } finally {
    await request.delete(`${API}/buckets/${b.id}`).catch(() => {})
  }
})

test.describe('app shell', () => {
  test('phone: bottom bar, no rail, account sheet, route focus and title', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await page.goto('/')
    const bar = page.getByRole('navigation', { name: 'Main' })
    await expect(bar).toBeVisible()
    await expect(bar.getByRole('link')).toHaveCount(4)
    await expect(bar.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    await expect(bar.getByRole('link', { name: 'Contracts' })).not.toHaveAttribute('aria-current', 'page')
    await expect(page.locator('aside')).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await bar.getByRole('link', { name: 'Contracts' }).click()
    await expect(page).toHaveURL(/\/contracts/)
    await expect(bar.getByRole('link', { name: 'Contracts' })).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('#page-title')).toBeFocused()
    await expect(page).toHaveTitle('Contracts · SubControl')

    const account = page.getByRole('button', { name: 'Account menu' })
    await account.click()
    const sheet = page.getByRole('dialog', { name: 'Account menu' })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Dark' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(account).toBeFocused()
  })

  test('desktop: rail, no bottom bar, account menu keyboard and focus return', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    const rail = page.locator('aside')
    await expect(rail).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1)
    await expect(rail.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    await expect(rail.getByRole('link', { name: 'Chat' })).not.toHaveAttribute('aria-current', 'page')

    const account = rail.getByRole('button', { name: 'Account menu' })
    await account.click()
    const menu = page.getByRole('menu', { name: 'Account menu' })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitemradio')).toHaveCount(3)
    await expect(menu.getByRole('menuitem', { name: 'Sign out' })).toBeVisible()
    await page.keyboard.press('ArrowDown')
    expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toMatch(/^menuitem/)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await expect(account).toBeFocused()

    await page.keyboard.press('Control+k')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('old routes redirect to the new map', async ({ page }) => {
    await page.goto('/buckets')
    await expect(page).toHaveURL(/\/settings\/buckets$/)
    await page.goto('/settings')
    await expect(page).toHaveURL(/\/settings\/ai$/)
    await page.goto('/users')
    await expect(page).toHaveURL(/\/settings\/users$/)
  })
})
