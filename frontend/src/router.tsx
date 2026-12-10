import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Outlet,
  useLocation,
  useParams,
} from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import Layout from './components/Layout'
import { contractsLoader } from './pages/Contracts/contractsLoader'
import SettingsIndex from './pages/Settings/SettingsIndex'
import Chat from './pages/Chat'
import Search from './pages/Search'
import AuthCallback from './pages/AuthCallback'

// Lazy-loaded so each screen's code is fetched only when it is first visited.
const Dashboard = lazy(() => import('./pages/Dashboard'))
const NotFound = lazy(() => import('./pages/NotFound'))
const ContractsPage = lazy(() => import('./pages/Contracts/ContractsPage'))
const SettingsLayout = lazy(() => import('./pages/Settings/SettingsLayout'))
const AiSettings = lazy(() => import('./pages/Settings/AiSettings'))
const BucketSettings = lazy(() => import('./pages/Settings/BucketSettings'))
const UsersSettings = lazy(() => import('./pages/Settings/UsersSettings'))
const Maintenance = lazy(() => import('./pages/Settings/Maintenance'))
const ImportHub = lazy(() => import('./pages/Import/ImportHub'))
const DesignGallery = import.meta.env.DEV ? lazy(() => import('./pages/DesignGallery')) : null

function PageFallback() {
  return (
    <div role="status" className="flex items-center justify-center py-24">
      <div className="size-8 animate-spin rounded-full border-2 border-ink-soft border-t-transparent" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  )
}

function lazyPage(node: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{node}</Suspense>
}

// ---------------------------------------------------------------------------
// RequireAuth — shows a spinner while auth is initialising; once resolved,
// either renders the app (authenticated) or waits while AuthContext redirects
// to Keycloak (unauthenticated).
// ---------------------------------------------------------------------------

function RequireAuth() {
  const { isLoading, isAuthenticated } = useAuth()

  if (isLoading) {
    return (
      <div className="flex h-dvh items-center justify-center bg-ground">
        <div role="status" className="text-center">
          <div className="mx-auto mb-3 size-8 animate-spin rounded-full border-2 border-ink-soft border-t-transparent" aria-hidden="true" />
          <p className="text-body text-ink-muted">Loading…</p>
        </div>
      </div>
    )
  }

  // Not authenticated — AuthContext is already calling signinRedirect().
  // Render nothing while the browser navigates to Keycloak.
  if (!isAuthenticated) return null

  return <Outlet />
}

// ---------------------------------------------------------------------------
// RequireAdmin — redirects non-admin users to the dashboard.
// ---------------------------------------------------------------------------

function RequireAdmin() {
  const { user } = useAuth()
  if (!user?.is_admin) return <Navigate to="/" replace />
  return <Outlet />
}

// ---------------------------------------------------------------------------
// Old bucket routes (redirect to the unified Contracts page)
// ---------------------------------------------------------------------------

function BucketRedirect({ kind }: { kind: 'subscription' | 'insurance' }) {
  const { bucketId } = useParams<{ bucketId: string }>()
  const location = useLocation()
  return (
    <Navigate
      to={`/contracts?bucket=${encodeURIComponent(bucketId ?? '')}&kind=${kind}`}
      replace
      state={location.state}
    />
  )
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const router = createBrowserRouter([
  // OIDC callback — outside Layout and auth guard, no token exists yet
  {
    path: '/auth/callback',
    element: <AuthCallback />,
  },

  // All authenticated routes wrapped in RequireAuth
  {
    element: <RequireAuth />,
    children: [
      ...(DesignGallery ? [{ path: '/__design', element: lazyPage(<DesignGallery />) }] : []),
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: lazyPage(<Dashboard />) },
          { path: 'contracts/*', loader: contractsLoader, element: lazyPage(<ContractsPage />) },
          { path: 'buckets', element: <Navigate to="/settings/buckets" replace /> },
          { path: 'buckets/:bucketId/subscriptions', element: <BucketRedirect kind="subscription" /> },
          { path: 'buckets/:bucketId/insurances', element: <BucketRedirect kind="insurance" /> },
          { path: 'subscriptions', element: <Navigate to="/settings/buckets" replace /> },
          { path: 'search', element: <Search /> },
          { path: 'chat', element: <Chat /> },
          { path: 'import', element: lazyPage(<ImportHub />) },
          {
            path: 'settings',
            element: lazyPage(<SettingsLayout />),
            children: [
              { index: true, element: <SettingsIndex /> },
              { path: 'buckets', element: lazyPage(<BucketSettings />) },
              // Admin-only sections
              {
                element: <RequireAdmin />,
                children: [
                  { path: 'ai', element: lazyPage(<AiSettings />) },
                  { path: 'users', element: lazyPage(<UsersSettings />) },
                  { path: 'maintenance', element: lazyPage(<Maintenance />) },
                ],
              },
            ],
          },
          // Anything else
          { path: '*', element: lazyPage(<NotFound />) },
          // Admin-only legacy path
          { element: <RequireAdmin />, children: [{ path: 'users', element: <Navigate to="/settings/users" replace /> }] },
        ],
      },
    ],
  },
])

export function AppRouter() {
  return <RouterProvider router={router} />
}
