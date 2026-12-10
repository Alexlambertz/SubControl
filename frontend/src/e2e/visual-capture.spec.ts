/**
 * Screenshot capture for the redesign work packages (docs/redesign/05-work-packages.md).
 * Skipped unless CAPTURE_DIR is set, so it never runs in normal CI.
 *
 *   CAPTURE_DIR=../.impeccable/review/wp2 CAPTURE_ROUTES="/" npm run test:e2e -- visual-capture
 *
 * CAPTURE_THEMES: "light,dark" (default). Files are named <route>.<viewport>.<theme>.png.
 *
 * CAPTURE_ROUTES: comma-separated paths; ":bucket" is replaced by the seeded bucket id.
 * All seeded data below is synthetic demo content, not real contracts.
 */
import { test } from '@playwright/test'
import fs from 'fs'
import path from 'path'

const API = `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 8000}/api`
const DIR = process.env.CAPTURE_DIR
const ROUTES = (process.env.CAPTURE_ROUTES ?? '/').split(',').map((r) => r.trim()).filter(Boolean)
const THEMES = (process.env.CAPTURE_THEMES ?? 'light,dark').split(',').map((t) => t.trim()) as ('light' | 'dark')[]
const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
]

test.skip(!DIR, 'set CAPTURE_DIR to capture screenshots')
test.setTimeout(120_000)

const DEMO = [
  ['Netflix', 'Netflix', 'monthly', 12.99, 'Streaming', 'Lea'],
  ['Telekom Internet', 'Telekom', 'monthly', 44.95, 'Telecom', 'Alex'],
  ['Hetzner Storage', 'Hetzner', 'monthly', 9.4, 'Hosting', 'Alex'],
  ['Fitnessstudio', 'McFit', 'monthly', 29.9, 'Sport', 'Lea'],
  ['Spotify Duo', 'Spotify', 'monthly', 17.99, 'Streaming', 'Alex'],
] as const

test('capture routes', async ({ page, request }) => {
  const bucket = (await (await request.post(`${API}/buckets`, { data: { name: `Household-${Date.now()}` } })).json()) as { id: string }
  const today = new Date()
  const iso = (d: number) => new Date(today.getFullYear(), today.getMonth(), d).toISOString().slice(0, 10)
  const days = [3, 5, 15, 21, 28]
  for (const [i, [name, provider, interval, amount, category, owner]] of DEMO.entries()) {
    await request.post(`${API}/buckets/${bucket.id}/subscriptions`, {
      data: { name, provider_name: provider, recurring_interval: interval, amount, currency: 'EUR', category_name: category, owner_name: owner, recurring_date: iso(days[i]) },
    })
  }
  await request.post(`${API}/buckets/${bucket.id}/subscriptions`, {
    data: { name: 'Netflix', provider_name: 'Netflix', recurring_interval: 'monthly', amount: 12.99, currency: 'EUR' },
  }) // deliberate duplicate for the review screens
  await request.post(`${API}/buckets/${bucket.id}/insurances`, {
    data: { name: 'Allianz Haftpflicht', insurer: 'Allianz', recurring_interval: 'yearly', amount: 84, currency: 'EUR', recurring_date: iso(12) },
  })
  fs.mkdirSync(DIR!, { recursive: true })
  try {
    for (const theme of THEMES) {
      await page.emulateMedia({ colorScheme: theme })
      await page.addInitScript((t) => localStorage.setItem('theme', t), theme)
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height })
        for (const route of ROUTES) {
          await page.goto(route.replace(':bucket', bucket.id))
          await page.waitForLoadState('networkidle')
          await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' })
          await page.waitForTimeout(400)
          const name = (route === '/' ? 'home' : route.replace(/[/?=&:]+/g, '-').replace(/^-|-$/g, '')) + `.${vp.name}.${theme}.png`
          // Grow the viewport instead of using fullPage, so fixed bars stay at the bottom edge.
          const height = await page.evaluate(() => document.documentElement.scrollHeight)
          await page.setViewportSize({ width: vp.width, height: Math.max(vp.height, height) })
          await page.waitForTimeout(150)
          await page.screenshot({ path: path.join(DIR!, name) })
          await page.setViewportSize({ width: vp.width, height: vp.height })
        }
      }
    }
  } finally {
    await request.delete(`${API}/buckets/${bucket.id}`).catch(() => {})
  }
})
