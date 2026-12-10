import { NavLink } from 'react-router-dom'
import { House, ListChecks, MessageCircle, Upload, type LucideIcon } from 'lucide-react'
import clsx from 'clsx'
import Icon from './Icon'

// eslint-disable-next-line react-refresh/only-export-components
export const NAV_ITEMS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/contracts', label: 'Contracts', icon: ListChecks },
  { to: '/import', label: 'Import', icon: Upload },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
]

export default function BottomBar() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-sheet border-t border-hairline bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-4">
        {NAV_ITEMS.map(({ to, label, icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  'group flex min-h-16 flex-col items-center justify-center gap-0.5 text-caption font-bold',
                  isActive ? 'text-action-text' : 'text-ink-soft hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={clsx(
                      'inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-(--duration-press)',
                      isActive ? 'bg-action-soft' : 'group-hover:bg-ground-deep',
                    )}
                  >
                    <Icon icon={icon} size={22} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
