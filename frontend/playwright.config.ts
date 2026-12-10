import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright E2E configuration.
 *
 * The tests expect:
 * - Backend: http://localhost:8000  (started automatically via webServer)
 * - Frontend: http://localhost:5173 (Vite dev server, started automatically)
 *
 * Both servers are auto-started when running `npm run test:e2e`.
 * Set DEV_MODE=true so no OIDC login is required.
 */
const BACKEND_PORT = process.env.E2E_BACKEND_PORT ?? '8000'
const FRONTEND_PORT = process.env.E2E_FRONTEND_PORT ?? '5173'

export default defineConfig({
  testDir: './src/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: `DEV_MODE=true DATABASE_URL="sqlite+aiosqlite:///./e2e_test_${BACKEND_PORT}.db" backend/.venv/bin/uvicorn backend.main:app --port ${BACKEND_PORT}`,
      url: `http://localhost:${BACKEND_PORT}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 30000,
      cwd: '../',
    },
    {
      command: `npm run dev -- --port ${FRONTEND_PORT} --strictPort`,
      url: `http://localhost:${FRONTEND_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 30000,
    },
  ],
})
