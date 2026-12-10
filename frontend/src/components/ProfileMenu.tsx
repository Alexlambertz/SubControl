/**
 * Account menu (theme, settings, users, sign out). Also hosts AnchoredMenu, the shared
 * menu-button primitive: a popover (role="menu", arrow keys, Escape, focus return) from
 * 768px up and a Sheet below.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type Ref,
} from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronUp, LogOut, Search, Settings, Users } from 'lucide-react'
import clsx from 'clsx'
import { useAuth } from '../auth/AuthContext'
import { useTheme, type Theme } from '../state/theme'
import Icon from './Icon'
import Sheet from './Sheet'
import SegmentedControl from './SegmentedControl'

const WIDE_QUERY = '(min-width: 768px)'

function subscribeWide(cb: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {}
  const mq = window.matchMedia(WIDE_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIsWide(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => typeof window.matchMedia === 'function' && window.matchMedia(WIDE_QUERY).matches,
    () => false,
  )
}

type Mode = 'menu' | 'sheet'
const ModeContext = createContext<{ mode: Mode; close: () => void }>({ mode: 'sheet', close: () => {} })

interface TriggerProps {
  ref: Ref<HTMLButtonElement>
  onClick: () => void
  'aria-haspopup': 'menu' | 'dialog'
  'aria-expanded': boolean
}

interface AnchoredMenuProps {
  /** Accessible name of the menu and the title of the sheet. */
  label: string
  trigger: (props: TriggerProps, open: boolean) => ReactNode
  children: ReactNode
  side?: 'bottom' | 'top'
  align?: 'start' | 'end'
  popoverClass?: string
}

const ITEM_SELECTOR = '[role="menuitem"],[role="menuitemradio"]'

export function AnchoredMenu({
  label,
  trigger,
  children,
  side = 'bottom',
  align = 'end',
  popoverClass,
}: AnchoredMenuProps) {
  const wide = useIsWide()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open || !wide) return
    const items = menuRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR)
    const checked = menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    ;(checked ?? items?.[0])?.focus()
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, wide])

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(ITEM_SELECTOR) ?? [])
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      setOpen(false)
      triggerRef.current?.focus()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(i + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i - 1 + items.length) % items.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1]?.focus()
    }
  }

  const onTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (wide && !open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault()
      setOpen(true)
    }
  }

  const triggerProps: TriggerProps = {
    ref: triggerRef,
    onClick: () => setOpen((o) => !o),
    'aria-haspopup': wide ? 'menu' : 'dialog',
    'aria-expanded': open,
  }

  return (
    <div ref={wrapRef} className="relative" onKeyDown={onTriggerKeyDown}>
      {trigger(triggerProps, open)}
      {open && wide ? (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={clsx(
            'absolute z-40 w-72 max-w-[calc(100vw-2rem)] rounded-card border border-hairline bg-surface p-2 text-ink shadow-float',
            side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2',
            align === 'end' ? 'right-0' : 'left-0',
            popoverClass,
          )}
        >
          <ModeContext.Provider value={{ mode: 'menu', close }}>{children}</ModeContext.Provider>
        </div>
      ) : null}
      {open && !wide ? (
        <Sheet title={label} onClose={() => setOpen(false)}>
          <ModeContext.Provider value={{ mode: 'sheet', close: () => setOpen(false) }}>
            {children}
          </ModeContext.Provider>
        </Sheet>
      ) : null}
    </div>
  )
}

const itemClass =
  'flex min-h-12 w-full items-center gap-3 rounded-field px-3 text-left text-body font-bold text-ink ' +
  'transition-colors duration-(--duration-press) hover:bg-ground-deep focus-visible:bg-ground-deep'

interface MenuItemProps {
  children: ReactNode
  /** Leading glyph or identity dot. */
  lead?: ReactNode
  to?: string
  onSelect?: () => void
  /** Radio-style choice: true when this is the current one. */
  checked?: boolean
  /** Keep the menu open after choosing. */
  keepOpen?: boolean
}

export function MenuItem({ children, lead, to, onSelect, checked, keepOpen }: MenuItemProps) {
  const { mode, close } = useContext(ModeContext)
  const role = mode === 'menu' ? (checked === undefined ? 'menuitem' : 'menuitemradio') : undefined
  const common = {
    role,
    tabIndex: mode === 'menu' ? -1 : undefined,
    className: itemClass,
  }
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {checked ? <Icon icon={Check} /> : null}
    </>
  )
  if (to) {
    return (
      <Link
        {...common}
        to={to}
        onClick={() => {
          onSelect?.()
          close()
        }}
      >
        {body}
      </Link>
    )
  }
  return (
    <button
      type="button"
      {...common}
      aria-checked={mode === 'menu' && checked !== undefined ? checked : undefined}
      aria-pressed={mode === 'sheet' && checked !== undefined ? checked : undefined}
      onClick={() => {
        onSelect?.()
        if (!keepOpen) close()
      }}
    >
      {body}
    </button>
  )
}

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

function ThemeChoice() {
  const { mode } = useContext(ModeContext)
  const { theme, setTheme } = useTheme()
  if (mode === 'sheet') {
    return (
      <div className="px-1 pb-2">
        <p className="mb-2 px-2 text-caption font-bold text-ink-soft">
          Theme
        </p>
        <SegmentedControl label="Theme" value={theme} options={THEMES} onChange={setTheme} className="w-full [&>button]:flex-1" />
      </div>
    )
  }
  return (
    <div role="group" aria-label="Theme">
      <p aria-hidden="true" className="px-3 pb-1 pt-2 text-caption font-bold text-ink-soft">
        Theme
      </p>
      {THEMES.map((t) => (
        <MenuItem key={t.value} checked={theme === t.value} keepOpen onSelect={() => setTheme(t.value)}>
          {t.label}
        </MenuItem>
      ))}
    </div>
  )
}

function Separator() {
  const { mode } = useContext(ModeContext)
  return <div role={mode === 'menu' ? 'separator' : undefined} aria-hidden={mode === 'sheet' || undefined} className="my-2 h-px bg-hairline" />
}

interface Props {
  /** "avatar" is the round header button; "row" is the wide rail row. */
  variant?: 'avatar' | 'row'
  /** Adds a "Search" entry, for headers with no room for the search button. */
  onSearch?: () => void
}

export default function ProfileMenu({ variant = 'avatar', onSearch }: Props) {
  const { user, logout } = useAuth()
  const isAdmin = user?.is_admin ?? false
  const name = user?.username ?? 'Account'
  const initial = name.trim().charAt(0).toUpperCase() || '?'

  const avatar = (
    <span
      aria-hidden="true"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ground-deep text-body font-extrabold text-ink"
    >
      {initial}
    </span>
  )

  return (
    <AnchoredMenu
      label="Account menu"
      side={variant === 'row' ? 'top' : 'bottom'}
      align={variant === 'row' ? 'start' : 'end'}
      trigger={(props, open) =>
        variant === 'avatar' ? (
          <button
            type="button"
            {...props}
            aria-label="Account menu"
            className={clsx(
              'inline-flex size-11 items-center justify-center rounded-full transition-colors hover:bg-ground-deep',
              open && 'bg-ground-deep',
            )}
          >
            {avatar}
          </button>
        ) : (
          <button
            type="button"
            {...props}
            aria-label="Account menu"
            className={clsx(
              'flex min-h-12 w-full items-center gap-3 rounded-full px-2 text-left text-body font-bold text-ink transition-colors hover:bg-ground-deep',
              open && 'bg-ground-deep',
            )}
          >
            {avatar}
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <Icon icon={ChevronUp} className="text-ink-soft" />
          </button>
        )
      }
    >
      {onSearch ? (
        <>
          <MenuItem onSelect={onSearch} lead={<Icon icon={Search} />}>
            Search
          </MenuItem>
          <Separator />
        </>
      ) : null}
      <ThemeChoice />
      <Separator />
      <MenuItem to={isAdmin ? '/settings/ai' : '/settings/buckets'} lead={<Icon icon={Settings} />}>
        Settings
      </MenuItem>
      {isAdmin ? (
        <MenuItem to="/settings/users" lead={<Icon icon={Users} />}>
          Users
        </MenuItem>
      ) : null}
      <Separator />
      <MenuItem onSelect={logout} lead={<Icon icon={LogOut} />}>
        Sign out
      </MenuItem>
    </AnchoredMenu>
  )
}
