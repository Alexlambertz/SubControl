/**
 * App shell: Rail (>=1024) or BottomBar (<1024), sticky PageHeader with the global
 * controls, and the routed page. Pages publish title/nav/actions via usePageChrome.
 */

import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import clsx from 'clsx'
import { useBucketScope } from '../state/bucketScope'
import { PageChromeProvider, usePageChromeValue } from '../state/pageChrome'
import AddContractSheet from './AddContractSheet'
import BottomBar from './BottomBar'
import BucketSwitcher from './BucketSwitcher'
import Button from './Button'
import Icon from './Icon'
import IconButton from './IconButton'
import PageHeader from './PageHeader'
import ProfileMenu, { useIsWide } from './ProfileMenu'
import Rail from './Rail'
import SearchSheet from './SearchSheet'
import { ToastProvider } from './Toast'

const ROUTE_TITLES: [string, string][] = [
  ['/settings/ai', 'AI'],
  ['/settings/buckets', 'Buckets'],
  ['/settings/users', 'Users'],
  ['/settings/maintenance', 'Maintenance'],
  ['/settings', 'Settings'],
  ['/contracts', 'Contracts'],
  ['/import', 'Import'],
  ['/chat', 'Chat'],
]

function routeTitle(pathname: string): string {
  if (pathname === '/') return 'Home'
  return ROUTE_TITLES.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1] ?? 'SubControl'
}

const SCOPE_ROUTES = ['/', '/contracts', '/import']
const ADD_ROUTES = ['/', '/contracts']

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)

function Shell() {
  const { pathname } = useLocation()
  const chrome = usePageChromeValue()
  const scope = useBucketScope()
  const wide = useIsWide()
  const [searchOpen, setSearchOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const lastPath = useRef(pathname)

  const title = chrome?.title ?? routeTitle(pathname)
  const scoped = SCOPE_ROUTES.includes(pathname) || pathname.startsWith('/contracts/')
  const canAdd = ADD_ROUTES.includes(pathname) || pathname.startsWith('/contracts/')

  useEffect(() => {
    document.title = `${title} · SubControl`
  }, [title])

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo(0, 0)
    document.getElementById('page-title')?.focus({ preventScroll: true })
  }, [pathname])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const tools = (
    <>
      {/* On phones the bucket switcher needs this room: Search moves into the account menu. */}
      <IconButton
        aria-label="Search"
        onClick={() => setSearchOpen(true)}
        className={clsx('xl:hidden', scoped && 'max-md:hidden')}
      >
        <Icon icon={Search} />
      </IconButton>
      <button
        type="button"
        aria-label="Search contracts"
        onClick={() => setSearchOpen(true)}
        className="hidden min-h-12 w-56 items-center gap-3 rounded-full border-[1.5px] border-field-border bg-surface px-4 text-left text-body text-ink-muted transition-colors hover:bg-ground-deep xl:flex 2xl:w-72"
      >
        <Icon icon={Search} />
        <span className="flex-1">Search contracts</span>
        <kbd className="font-sans text-caption">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      {canAdd ? (
        <Button onClick={() => setAddOpen(true)} className="max-lg:hidden">
          <Icon icon={Plus} />
          Add contract
        </Button>
      ) : null}
      <div className="lg:hidden">
        <ProfileMenu onSearch={scoped && !wide ? () => setSearchOpen(true) : undefined} />
      </div>
    </>
  )

  return (
    <div className="min-h-dvh bg-ground text-ink lg:pl-[264px]">
      <a
        href="#main"
        className="sr-only rounded-full bg-surface px-5 py-3 text-body font-bold text-action-text shadow-float focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50"
      >
        Skip to content
      </a>
      <Rail />
      <div className="mx-auto w-full max-w-[672px] px-4 md:max-w-[816px] md:px-6 lg:max-w-[1264px] lg:px-8">
        <PageHeader
          title={title}
          titleNav={chrome?.titleNav}
          back={chrome?.back}
          nav={chrome?.nav}
          actions={chrome?.actions}
          scope={scoped ? <BucketSwitcher /> : undefined}
          tools={tools}
        />
        <main
          id="main"
          tabIndex={-1}
          className={clsx(
            'pt-2 outline-none! lg:pb-12',
            canAdd
              ? 'pb-[calc(env(safe-area-inset-bottom)+9.5rem)]'
              : 'pb-[calc(env(safe-area-inset-bottom)+6rem)]',
          )}
        >
          <Outlet />
        </main>
      </div>
      <BottomBar />
      {canAdd ? (
        <Button
          onClick={() => setAddOpen(true)}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] right-4 z-30 shadow-float lg:hidden"
        >
          <Icon icon={Plus} />
          Add contract
        </Button>
      ) : null}
      <SearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} />
      {addOpen ? (
        <AddContractSheet
          bucketId={scope.bucketId === 'all' ? undefined : scope.bucketId}
          onClose={() => setAddOpen(false)}
        />
      ) : null}
    </div>
  )
}

export default function Layout() {
  return (
    <PageChromeProvider>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </PageChromeProvider>
  )
}
