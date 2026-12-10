import { Link, NavLink, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import { useBucketScope } from '../state/bucketScope'
import { version } from '../../package.json'
import Icon from './Icon'
import ProfileMenu from './ProfileMenu'
import { NAV_ITEMS } from './BottomBar'

export default function Rail() {
  const { pathname } = useLocation()
  const { bucketId, buckets, bucketColor } = useBucketScope()

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col bg-ground px-4 pb-4 pt-6 lg:flex">
      <Link
        to="/"
        className="mb-6 rounded-full px-3 py-2 text-title font-extrabold text-ink"
      >
        SubControl
      </Link>

      <nav aria-label="Main">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  clsx(
                    'flex min-h-12 items-center gap-3 rounded-full px-4 text-body font-bold transition-colors duration-(--duration-press)',
                    isActive ? 'bg-action-soft text-action-text' : 'text-ink-soft hover:bg-ground-deep hover:text-ink',
                  )
                }
              >
                <Icon icon={icon} size={22} />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {buckets.length > 0 ? (
        <nav aria-label="Buckets" className="mt-8 min-h-0 flex-1 overflow-y-auto">
          <h2 className="px-4 pb-2 text-caption font-bold text-ink-soft">Buckets</h2>
          <ul className="space-y-1">
            {buckets.map((b) => {
              const current = pathname.startsWith('/contracts') && bucketId === b.id
              return (
                <li key={b.id}>
                  <Link
                    to={`/contracts?bucket=${b.id}`}
                    aria-current={current ? 'page' : undefined}
                    className={clsx(
                      'flex min-h-11 items-center gap-3 rounded-full px-4 text-body font-medium transition-colors duration-(--duration-press)',
                      current ? 'bg-ground-deep text-ink' : 'text-ink-soft hover:bg-ground-deep hover:text-ink',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: bucketColor(b.id) }}
                    />
                    <span className="min-w-0 truncate">{b.name}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      ) : (
        <div className="flex-1" />
      )}

      <div className="mt-4 shrink-0">
        <ProfileMenu variant="row" />
        <p className="px-3 pt-2 text-caption text-ink-muted">v{version}</p>
      </div>
    </aside>
  )
}
