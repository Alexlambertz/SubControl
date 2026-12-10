/**
 * OIDC redirect callback handler — /auth/callback
 *
 * Keycloak redirects here after the user logs in.
 *
 * Security model
 * --------------
 * The authorization code + PKCE code_verifier are sent to the backend
 * POST /api/auth/exchange, which appends the client_secret server-side
 * before forwarding to Keycloak. The client_secret never touches the browser.
 *
 * Flow
 * ----
 * 1. Read `code` and `state` from the callback URL.
 * 2. Read the PKCE `code_verifier` (and the original return-to path) from
 *    oidc-client-ts's sessionStorage entry (`oidc.<state>`).
 * 3. POST to /api/auth/exchange — backend completes the token exchange.
 * 4. Store the access token, upsert the user, clean up sessionStorage.
 * 5. Full-page redirect to the original URL the user was trying to reach.
 */

import { useEffect, useRef, useState } from 'react'
import { WebStorageStateStore } from 'oidc-client-ts'
import { setAccessToken } from '../api/client'
import { scheduleTokenRefresh } from '../auth/tokenRefresh'
import { usersApi } from '../api/users'
import Button from '../components/Button'

/**
 * Shape of the PKCE state object stored by oidc-client-ts.
 * `data` holds the user-provided value from signinRedirect({ state: ... }).
 * `code_verifier` is the PKCE secret generated before the redirect.
 */
interface OidcState {
  code_verifier: string
  data?: unknown   // return-to path we passed as `state` to signinRedirect()
}

const SIGN_IN_FAILED = 'Your sign-in couldn’t be completed. Please try again.'
const SIGN_IN_TIMEOUT_MS = 15_000

/**
 * Only same-origin paths are allowed: a single leading "/" (a "//" or "/\"
 * prefix would be read by browsers as a protocol-relative URL to another host).
 */
function safeReturnTo(value: unknown): string {
  return typeof value === 'string' && /^\/(?![/\\])/.test(value) ? value : '/'
}

export default function AuthCallback() {
  const [error, setError] = useState<string | null>(null)
  // StrictMode runs effects twice in development; the second run would
  // re-post the already-used authorization code and fail.
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    const timer = window.setTimeout(() => {
      console.error('[AuthCallback] timed out waiting for the token exchange')
      setError((prev) => prev ?? SIGN_IN_FAILED)
    }, SIGN_IN_TIMEOUT_MS)

    async function handle() {
      try {
        const params = new URLSearchParams(window.location.search)
        const code = params.get('code')
        const stateKey = params.get('state')

        if (!code || !stateKey) {
          throw new Error('Missing code or state in callback URL')
        }

        // Retrieve the PKCE code_verifier (and return-to path) that
        // oidc-client-ts stored before redirecting to Keycloak.
        //
        // We use WebStorageStateStore with sessionStorage — matching the
        // explicit stateStore config in AuthContext's buildUserManager.
        // Using the API (rather than raw getItem) ensures the "oidc." prefix
        // is applied consistently regardless of future library changes.
        const stateStore = new WebStorageStateStore({ store: window.sessionStorage })
        const storedRaw = await stateStore.get(stateKey)
        if (!storedRaw) {
          throw new Error('OIDC session state not found (sign-in expired)')
        }
        const stored = JSON.parse(storedRaw) as OidcState
        const { code_verifier } = stored
        // oidc-client-ts stores the user-provided signinRedirect({ state })
        // value under the key "data", not "state".
        const returnTo = safeReturnTo(stored.data)

        // Exchange the code via the backend — client_secret is added server-side
        const exchangeResp = await fetch('/api/auth/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            code_verifier,
            redirect_uri: `${window.location.origin}/auth/callback`,
          }),
        })

        if (!exchangeResp.ok) {
          const detail = await exchangeResp.text()
          throw new Error(`Token exchange failed (${exchangeResp.status}): ${detail}`)
        }

        const { access_token, refresh_token, expires_in = 300 } = (await exchangeResp.json()) as {
          access_token: string
          refresh_token?: string
          expires_in?: number
        }

        // Persist tokens for session restoration on next page load
        window.sessionStorage.setItem('subcontrol.access_token', access_token)
        window.sessionStorage.setItem('subcontrol.token_expires_at', String(Date.now() + expires_in * 1000))
        if (refresh_token) window.sessionStorage.setItem('subcontrol.refresh_token', refresh_token)
        setAccessToken(access_token)

        // Schedule proactive renewal before the token expires
        scheduleTokenRefresh(expires_in)

        // Upsert user in DB and record last_login
        await usersApi.login()

        // Clean up OIDC flow state — no longer needed
        await stateStore.remove(stateKey)

        // Full page replace so AuthContext re-initialises cleanly
        window.location.replace(returnTo)
      } catch (err) {
        console.error('[AuthCallback] error:', err)
        window.clearTimeout(timer)
        setError(SIGN_IN_FAILED)
      }
    }

    void handle()
  }, [])

  if (error) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-ground p-4 text-ink">
        <div
          role="alert"
          className="flex w-full max-w-sm flex-col items-start gap-4 rounded-card bg-surface p-6 shadow-card md:p-8"
        >
          <h1 className="text-title font-extrabold text-ink">Sign-in failed</h1>
          <p className="text-body text-ink-soft">{error}</p>
          <Button onClick={() => window.location.replace('/')}>Try again</Button>
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-ground p-4 text-ink">
      <div
        role="status"
        className="flex w-full max-w-sm flex-col items-center gap-4 rounded-card bg-surface p-8 text-center shadow-card"
      >
        <div
          aria-hidden="true"
          className="size-8 animate-spin rounded-full border-2 border-ink-soft border-t-transparent"
        />
        <p className="text-body font-bold text-ink">Signing you in…</p>
      </div>
    </main>
  )
}
