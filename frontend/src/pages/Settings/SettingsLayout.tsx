/**
 * Settings shell. The title goes through usePageChrome.
 * Phone: /settings is a section list titled "Settings"; a section is titled by its
 * name and has a back link to the list.
 * Desktop: side tabs on the left, the section on the right.
 */
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronRight } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'
import { usePageChrome } from '../../state/pageChrome'
import Icon from '../../components/Icon'
import { visibleSections, type SettingsSection } from './sections'
import { useIsDesktop } from './useIsDesktop'

function SectionNav({ sections, variant }: { sections: SettingsSection[]; variant: 'tabs' | 'list' }) {
  if (variant === 'tabs') {
    return (
      <nav aria-label="Settings sections">
        <ul className="flex flex-col gap-1">
          {sections.map((s) => (
            <li key={s.id}>
              <NavLink
                to={`/settings/${s.id}`}
                className={({ isActive }) =>
                  clsx(
                    'flex min-h-11 items-center gap-3 rounded-full px-4 text-body font-bold',
                    'transition-colors duration-(--duration-press) ease-out-quart',
                    isActive ? 'bg-action-soft text-action-text' : 'text-ink-soft hover:bg-ground-deep hover:text-ink',
                  )
                }
              >
                <Icon icon={s.icon} />
                {s.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    )
  }
  return (
    <nav aria-label="Settings sections">
      <ul className="divide-y divide-hairline overflow-hidden rounded-card bg-surface shadow-card">
        {sections.map((s) => (
          <li key={s.id}>
            <NavLink
              to={`/settings/${s.id}`}
              className="flex min-h-14 items-center gap-3 px-5 text-body font-bold text-ink transition-colors hover:bg-ground-deep"
            >
              <Icon icon={s.icon} className="text-ink-soft" />
              <span className="flex-1">{s.label}</span>
              <Icon icon={ChevronRight} className="text-ink-muted" />
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default function SettingsLayout() {
  const { user } = useAuth()
  const sections = visibleSections(!!user?.is_admin)
  const isDesktop = useIsDesktop()
  const { pathname } = useLocation()
  const atList = /^\/settings\/?$/.test(pathname)

  const section = sections.find((s) => pathname.startsWith(`/settings/${s.id}`))
  const title = !isDesktop && section ? section.label : 'Settings'

  usePageChrome(
    {
      title,
      back: !isDesktop && !atList ? { label: 'Settings', to: '/settings' } : undefined,
    },
    [isDesktop, atList, title],
  )

  if (isDesktop) {
    return (
      <div className="grid grid-cols-[200px_minmax(0,1fr)] gap-8">
        <SectionNav sections={sections} variant="tabs" />
        <div className="min-w-0 max-w-2xl">
          <Outlet />
        </div>
      </div>
    )
  }

  return (
    <div className="min-w-0">
      {atList ? <SectionNav sections={sections} variant="list" /> : <Outlet />}
    </div>
  )
}
