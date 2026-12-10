import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import clsx from 'clsx'
import type { PageChromeTitleNav } from '../state/pageChrome'
import Icon from './Icon'
import IconButton from './IconButton'

interface Back {
  label: string
  to?: string
  onClick?: () => void
}

interface Props {
  title: ReactNode
  titleNav?: PageChromeTitleNav
  back?: Back
  /** Page navigation next to the title, e.g. month arrows. */
  nav?: ReactNode
  /** Page actions, left of the global tools. */
  actions?: ReactNode
  /** Scope control (bucket switcher); right-aligned beside the title. */
  scope?: ReactNode
  /** Global shell controls (search, add, account). */
  tools?: ReactNode
}

export default function PageHeader({ title, titleNav, back, nav, actions, scope, tools }: Props) {
  // Below 1024px everything shares one row: the scope control takes what is left and
  // truncates. Without it the title takes that room instead.
  const titleSize = scope ? 'shrink-0' : 'flex-1 lg:flex-none'
  return (
    <header className="sticky top-0 z-20 -mx-4 bg-ground px-4 pb-2 pt-3 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 lg:pb-4 lg:pt-6">
      <div className="flex items-center gap-x-1 md:gap-x-2 lg:gap-x-3">
        {back ? (
          back.to ? (
            <Link
              to={back.to}
              aria-label={back.label}
              className="order-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-ground-deep hover:text-ink"
            >
              <Icon icon={ChevronLeft} />
            </Link>
          ) : (
            <IconButton aria-label={back.label} onClick={back.onClick} className="order-1">
              <Icon icon={ChevronLeft} />
            </IconButton>
          )
        ) : null}
        {titleNav ? (
          <div className={clsx('order-1 -ml-3 flex min-w-0 items-center lg:-ml-2 lg:gap-1', titleSize)}>
            {titleNav.previous}
            <h1
              id="page-title"
              tabIndex={-1}
              className="min-w-0 text-title font-extrabold text-ink outline-none! lg:text-headline"
            >
              {titleNav.heading}
            </h1>
            {titleNav.next}
          </div>
        ) : (
          <h1
            id="page-title"
            tabIndex={-1}
            className={clsx(
              'order-1 min-w-0 truncate text-title font-extrabold text-ink outline-none! lg:text-headline',
              titleSize,
            )}
          >
            {title}
          </h1>
        )}
        {nav ? <div className="order-2 flex items-center gap-1">{nav}</div> : null}
        {scope ? (
          // A size container below 1024px, so the switcher can drop its label when squeezed.
          <div className="order-3 flex min-w-0 flex-1 justify-end max-lg:@container lg:ml-auto lg:flex-initial [&>*]:min-w-0">
            {scope}
          </div>
        ) : null}
        {actions || tools ? (
          <div
            className={clsx(
              'order-4 -mr-1 flex shrink-0 items-center gap-1 md:gap-2 lg:mr-0',
              !scope && 'lg:ml-auto',
            )}
          >
            {actions}
            {tools}
          </div>
        ) : null}
      </div>
    </header>
  )
}
