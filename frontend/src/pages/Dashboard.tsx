/**
 * Home, "the glance": what this month costs, what is coming up, where it goes, and the year.
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import clsx from 'clsx'
import { bucketsApi } from '../api/buckets'
import { dashboardApi } from '../api/dashboard'
import { useBucketScope } from '../state/bucketScope'
import { usePageChrome } from '../state/pageChrome'
import AddContractSheet from '../components/AddContractSheet'
import Button from '../components/Button'
import { buttonClasses } from '../components/buttonClasses'
import Card from '../components/Card'
import ComingUpRow from '../components/ComingUpRow'
import ContractSheet from '../components/ContractSheet'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import IconButton from '../components/IconButton'
import Money from '../components/Money'
import MonthPicker, { currentMonth, formatMonth, shiftMonth } from '../components/MonthPicker'
import MonthSummary, { formatMoneyText } from '../components/MonthSummary'
import QueryError from '../components/QueryError'
import Skeleton from '../components/Skeleton'
import type { CategoryTotal, SubscriptionSummaryItem, YearlySummary } from '../types'

const COMING_UP = 5
const TOP_CATEGORIES = 5

const LINK =
  'inline-flex min-h-11 items-center rounded-field px-1 text-body font-bold text-action-text underline hover:bg-action-soft'

interface CategoryRow {
  label: string
  total: number
  /** The categories this row stands for ("Other" covers several). */
  categories: string[]
}

function categoryRows(byCategory: CategoryTotal[]): CategoryRow[] {
  const sorted = [...byCategory].sort((a, b) => b.total - a.total)
  const row = (c: CategoryTotal) => ({ label: c.category, total: c.total, categories: [c.category] })
  if (sorted.length <= TOP_CATEGORIES + 1) return sorted.map(row)
  const rest = sorted.slice(TOP_CATEGORIES)
  return [
    ...sorted.slice(0, TOP_CATEGORIES).map(row),
    {
      label: 'Other',
      total: rest.reduce((sum, c) => sum + c.total, 0),
      categories: rest.map((c) => c.category),
    },
  ]
}

export default function Dashboard() {
  const [month, setMonth] = useState(() => currentMonth())
  const [pickerOpen, setPickerOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [openItem, setOpenItem] = useState<SubscriptionSummaryItem | null>(null)
  const [filter, setFilter] = useState<{ scope: string; label: string } | null>(null)
  const queryClient = useQueryClient()
  const { bucketId, buckets, bucketColor } = useBucketScope()
  const bucketsQuery = useQuery({ queryKey: ['buckets'], queryFn: bucketsApi.list })

  const scopedId = bucketId === 'all' ? undefined : bucketId
  const year = Number(month.slice(0, 4))

  // One query for both modes, so the sentence never mixes two months.
  const glance = useQuery({
    queryKey: ['dashboard', 'glance', month, bucketId],
    queryFn: async () => {
      const [real, average] = await Promise.all([
        dashboardApi.getSummary({ mode: 'real', month, bucket_id: scopedId }),
        dashboardApi.getSummary({ mode: 'average', month, bucket_id: scopedId }),
      ])
      return { month, bucketId, real, average }
    },
    enabled: !bucketsQuery.isPending,
    placeholderData: keepPreviousData,
  })

  const yearly = useQuery({
    queryKey: ['dashboard-yearly', year, bucketId],
    queryFn: () => dashboardApi.getYearlySummary({ year, bucket_id: scopedId }),
    enabled: !bucketsQuery.isPending,
    placeholderData: keepPreviousData,
  })

  usePageChrome(
    {
      title: 'Home',
      titleNav: {
        previous: (
          <IconButton aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
            <Icon icon={ChevronLeft} />
          </IconButton>
        ),
        heading: (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`${formatMonth(month, 'long')}, choose month`}
            onClick={() => setPickerOpen(true)}
            className="num min-h-11 whitespace-nowrap rounded-full font-extrabold md:px-1 transition-colors hover:bg-ground-deep max-[359px]:text-lead"
          >
            <span className="md:hidden lg:inline xl:hidden">{formatMonth(month, 'short')}</span>
            <span className="hidden md:inline lg:hidden xl:inline">{formatMonth(month, 'long')}</span>
          </button>
        ),
        next: (
          <IconButton aria-label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
            <Icon icon={ChevronRight} />
          </IconButton>
        ),
      },
    },
    [month],
  )

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard-yearly'] })
    void queryClient.invalidateQueries({ queryKey: ['buckets'] })
  }

  const closeAdd = () => {
    setAddOpen(false)
    refresh()
  }

  // Also after a plain close: documents may have changed inside the sheet.
  const closeContract = () => {
    setOpenItem(null)
    refresh()
  }

  const data = glance.data
  const inScope = buckets.filter((b) => bucketId === 'all' || b.id === bucketId)
  const contractCount = inScope.reduce(
    (sum, b) => sum + (b.subscription_count ?? 0) + (b.insurance_count ?? 0),
    0,
  )
  const noContracts =
    data !== undefined &&
    contractCount === 0 &&
    data.real.subscriptions.length === 0 &&
    data.average.subscriptions.length === 0

  let content
  if (glance.isError) {
    content = <QueryError what="this month’s spending" onRetry={() => void glance.refetch()} />
  } else if (!data) {
    content = <HomeSkeleton />
  } else if (noContracts) {
    const bucketName = scopedId ? inScope[0]?.name : undefined
    content = (
      <Card>
        {buckets.length === 0 ? (
          <EmptyState
            action={
              <Link to="/settings/buckets" className={buttonClasses()}>
                Create a bucket
              </Link>
            }
          >
            Buckets keep contracts apart, like Household and Business. Create one to start.
          </EmptyState>
        ) : (
          <EmptyState
            action={<Button onClick={() => setAddOpen(true)}>Add your first contract</Button>}
          >
            No contracts {bucketName ? `in ${bucketName} ` : ''}yet. Add one to see what you pay each
            month.
          </EmptyState>
        )}
      </Card>
    )
  } else {
    const scopeKey = `${data.month}|${data.bucketId}`
    const rows = categoryRows(data.real.by_category)
    const selected =
      filter?.scope === scopeKey ? rows.find((r) => r.label === filter.label) : undefined

    content = (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:gap-5">
          <MonthSummary
            month={data.month}
            total={data.real.total_monthly}
            usual={data.average.total_monthly}
          />
          <ComingUp
            month={data.month}
            items={data.real.subscriptions}
            scopedId={data.bucketId === 'all' ? undefined : data.bucketId}
            filter={selected}
            onClearFilter={() => setFilter(null)}
            onOpen={setOpenItem}
            bucketColor={bucketColor}
            bucketName={
              data.bucketId === 'all' && buckets.length > 1
                ? (id) => buckets.find((b) => b.id === id)?.name
                : undefined
            }
          />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:gap-5">
          {rows.length > 0 ? (
            <WhereItGoes
              rows={rows}
              selected={selected?.label}
              onSelect={(label) =>
                setFilter(label === selected?.label ? null : { scope: scopeKey, label })
              }
            />
          ) : null}
          <YearCard
            year={year}
            data={yearly.data}
            isError={yearly.isError}
            onRetry={() => void yearly.refetch()}
            month={month}
            onSelect={setMonth}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="relative">
      <p
        role="status"
        className={clsx(
          'pointer-events-none absolute -top-2 right-2 z-10 rounded-full text-caption font-bold text-ink-soft',
          glance.isPlaceholderData && 'bg-ground-deep px-3 py-1 shadow-card',
        )}
      >
        {glance.isPlaceholderData ? 'Updating…' : ''}
      </p>
      {content}
      {pickerOpen ? (
        <MonthPicker value={month} onChange={setMonth} onClose={() => setPickerOpen(false)} />
      ) : null}
      {addOpen ? <AddContractSheet bucketId={scopedId} onClose={closeAdd} /> : null}
      {openItem?.id && openItem.bucket_id ? (
        <ContractSheet
          bucketId={openItem.bucket_id}
          kind={openItem.kind}
          contractId={openItem.id}
          onClose={closeContract}
          onSaved={closeContract}
        />
      ) : null}
    </div>
  )
}

function ComingUp({
  month,
  items,
  scopedId,
  filter,
  onClearFilter,
  onOpen,
  bucketColor,
  bucketName,
}: {
  month: string
  items: SubscriptionSummaryItem[]
  scopedId?: string
  filter?: CategoryRow
  onClearFilter: () => void
  onOpen: (item: SubscriptionSummaryItem) => void
  bucketColor: (id: string) => string
  bucketName?: (id: string) => string | undefined
}) {
  const now = new Date()
  const thisMonth = currentMonth(now)
  const today = `${thisMonth}-${String(now.getDate()).padStart(2, '0')}`
  const monthName = formatMonth(month, 'name')
  const past = month < thisMonth

  const sorted = [...items].sort(
    (a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.name.localeCompare(b.name),
  )
  // A category filter shows everything behind its bar, including what is already paid.
  const shown = filter
    ? sorted.filter((s) => filter.categories.includes(s.category))
    : sorted
        .filter((s) => month !== thisMonth || (s.due_date ?? '') >= today)
        .slice(0, COMING_UP)

  const params = new URLSearchParams({ month })
  if (scopedId) params.set('bucket', scopedId)

  return (
    <Card as="section" aria-labelledby="coming-up-title" className="px-3 sm:px-3">
      <div className="flex min-h-11 items-center justify-between gap-3 px-2 sm:px-3">
        <h2 id="coming-up-title" className="text-lead font-extrabold text-ink sm:text-title">
          {past ? `Paid in ${monthName}` : 'Coming up'}
        </h2>
        {items.length > 0 ? (
          <Link to={`/contracts?${params}`} className={LINK}>
            See all {items.length}
          </Link>
        ) : null}
      </div>
      {filter ? (
        <div className="px-2 pb-1 sm:px-3">
          <button
            type="button"
            onClick={onClearFilter}
            aria-label={`Clear category filter: ${filter.label}`}
            className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-action-soft px-4 text-body font-bold text-action-text"
          >
            <span className="truncate">{filter.label}</span>
            <Icon icon={X} className="shrink-0" />
          </button>
        </div>
      ) : null}
      {shown.length > 0 ? (
        <ul className="divide-y divide-hairline">
          {shown.map((item) => (
            <li key={`${item.kind}:${item.id}`}>
              <ComingUpRow
                item={item}
                color={bucketColor(item.bucket_id ?? '')}
                bucketName={bucketName?.(item.bucket_id ?? '')}
                onOpen={() => onOpen(item)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2 py-4 text-body text-ink-soft sm:px-3">
          {items.length === 0
            ? `Nothing ${past ? 'was' : 'is'} due in ${monthName}.`
            : `Everything for ${monthName} is already paid.`}
        </p>
      )}
    </Card>
  )
}

function WhereItGoes({
  rows,
  selected,
  onSelect,
}: {
  rows: CategoryRow[]
  selected?: string
  onSelect: (label: string) => void
}) {
  const max = Math.max(...rows.map((r) => r.total), 0)
  return (
    <Card as="section" aria-labelledby="where-title" className="px-3 sm:px-3">
      <h2 id="where-title" className="px-2 text-lead font-extrabold text-ink sm:px-3 sm:text-title">
        Where it goes
      </h2>
      <ul className="mt-2">
        {rows.map((row) => (
          <li key={row.label}>
            <button
              type="button"
              aria-pressed={selected === row.label}
              onClick={() => onSelect(row.label)}
              className={clsx(
                'grid min-h-11 w-full grid-cols-[minmax(0,6.5rem)_minmax(3rem,1fr)_auto] items-center gap-3 lg:gap-2 xl:gap-3 rounded-field px-2 text-left text-body transition-colors sm:px-3',
                selected === row.label ? 'bg-action-soft' : 'hover:bg-ground-deep',
              )}
            >
              <span className="truncate text-ink" title={row.label}>
                {row.label}
              </span>
              <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-track">
                <span
                  className="block h-full rounded-full bg-ink"
                  style={{ width: `${max > 0 ? (row.total / max) * 100 : 0}%` }}
                />
              </span>
              <Money amount={row.total} className="text-right xl:min-w-20 font-extrabold text-ink" />
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function YearCard({
  year,
  data,
  isError,
  onRetry,
  month,
  onSelect,
}: {
  year: number
  data?: YearlySummary
  isError: boolean
  onRetry: () => void
  month: string
  onSelect: (month: string) => void
}) {
  const shownYear = data?.year ?? year
  const title = shownYear === new Date().getFullYear() ? 'The year so far' : `The year ${shownYear}`
  const max = Math.max(...(data?.months.map((m) => m.total) ?? []), 0)
  const peak = data?.months.find((m) => m.total === max)

  return (
    <Card as="section" aria-labelledby="year-title">
      <h2 id="year-title" className="text-lead font-extrabold text-ink sm:text-title">
        {title}
      </h2>
      {isError ? (
        <QueryError what="the yearly overview" onRetry={onRetry} className="mt-3" />
      ) : !data ? (
        <div role="status" className="mt-4">
          <span className="sr-only">Loading the year…</span>
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <>
          <p className="sr-only">
            {max > 0 && peak
              ? `The most expensive month of ${data.year} is ${formatMonth(peak.month, 'name')} at ${formatMoneyText(max)}.`
              : `Nothing is due in ${data.year}.`}
          </p>
          <div role="group" aria-label={`Months of ${data.year}`} className="-mx-1 mt-3 flex">
            {data.months.map((m) => {
              const selected = m.month === month
              const label = `${formatMonth(m.month, 'long')}: ${formatMoneyText(m.total)}`
              return (
                <button
                  key={m.month}
                  type="button"
                  aria-pressed={selected}
                  aria-label={label}
                  title={label}
                  onClick={() => onSelect(m.month)}
                  className="group flex min-w-0 flex-1 flex-col items-center gap-2 rounded-lg px-0.5 pt-1 sm:px-1"
                >
                  <span aria-hidden="true" className="flex h-32 w-full items-end">
                    <span
                      className={clsx(
                        'w-full rounded-md transition-colors',
                        selected ? 'bg-ink' : 'bg-track group-hover:bg-track-ontop',
                      )}
                      style={{ height: `max(0.25rem, ${max > 0 ? (m.total / max) * 100 : 0}%)` }}
                    />
                  </span>
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'text-caption',
                      selected ? 'font-extrabold text-ink' : 'text-ink-muted',
                    )}
                  >
                    {m.label.slice(0, 1)}
                  </span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </Card>
  )
}

function HomeSkeleton() {
  return (
    <div
      role="status"
      className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start lg:gap-5"
    >
      <span className="sr-only">Loading your month…</span>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:gap-5">
        <Card className="p-5 sm:p-6 lg:p-7">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="mt-3 h-12 w-3/4" />
          <Skeleton className="mt-3 h-5 w-2/3" />
          <Skeleton className="mt-8 h-3.5 w-full rounded-full" />
          <Skeleton className="mt-4 h-4 w-1/3" />
        </Card>
        <Card>
          <Skeleton className="h-6 w-32" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="mt-4 flex items-center gap-4">
              <Skeleton className="h-10 w-11" />
              <div className="flex-1">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="mt-2 h-4 w-1/3" />
              </div>
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </Card>
      </div>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 lg:gap-5">
        <Card>
          <Skeleton className="h-6 w-36" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="mt-4 h-4 w-full" />
          ))}
        </Card>
        <Card>
          <Skeleton className="h-6 w-36" />
          <Skeleton className="mt-4 h-32 w-full" />
        </Card>
      </div>
    </div>
  )
}
