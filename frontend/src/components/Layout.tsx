/**
 * Root layout — Sidebar + TopBar + page content.
 *
 * On mobile the sidebar is an off-canvas drawer toggled by a hamburger
 * button in the TopBar.  On lg+ screens it is always visible.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const openerRef = useRef<HTMLElement | null>(null)

  const toggleSidebar = useCallback(() => {
    if (!sidebarOpen) openerRef.current = document.activeElement as HTMLElement | null
    setSidebarOpen((open) => !open)
  }, [sidebarOpen])

  useEffect(() => {
    if (!sidebarOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [sidebarOpen])

  // Return focus to the control that opened the drawer.
  useEffect(() => {
    if (sidebarOpen) return
    const opener = openerRef.current
    openerRef.current = null
    if (opener?.isConnected) opener.focus()
  }, [sidebarOpen])

  return (
    <div className="flex h-dvh bg-gray-50 text-gray-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-blue-700 focus:shadow-lg"
      >
        Skip to content
      </a>

      {/* Mobile backdrop — closes sidebar on tap */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <TopBar menuOpen={sidebarOpen} onMenuToggle={toggleSidebar} />
        <main id="main" tabIndex={-1} className="flex-1 overflow-auto p-4 md:p-6 outline-none">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
