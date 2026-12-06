/**
 * Dashboard page — monthly spend summary + yearly real-cost overview.
 */

import { useState, useCallback, useEffect, useRef } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  AreaChart, Area, CartesianGrid, ReferenceLine, useActiveTooltipLabel,
} from 'recharts'
import { TrendingUp, Filter, X, CalendarDays, Shield } from 'lucide-react'
import { dashboardApi } from '../api/dashboard'
import { bucketsApi } from '../api/buckets'
import CurrencyDisplay from '../components/CurrencyDisplay'
import MonthPicker from '../components/MonthPicker'
import IntervalBadge from '../components/IntervalBadge'
import SortableTable, { type Column } from '../components/SortableTable'
import SegmentedControl from '../components/SegmentedControl'
import QueryError from '../components/QueryError'
import type { MonthTotal, SubscriptionSummaryItem } from '../types'

// Neutral, non-semantic palette: red/green would read as good/bad here.
const COLORS = [
  '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6',
  '#f97316', '#6366f1', '#0ea5e9', '#a855f7',
]

// Hash the name so a category keeps its colour across filters and reloads.
function colorFor(category: string): string {
  let h = 0
  for (const ch of category) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

const MODE_OPTIONS: { value: 'average' | 'real'; label: string }[] = [
  { value: 'average', label: 'Average monthly' },
  { value: 'real', label: 'Real monthly' },
]

const fmtEur = (v: number) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR' }).format(v)

const fmtEurCompact = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
})

const shortLabel = (text: string, max = 14) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

/**
 * Recharts v3 no longer passes chart-coordinate data (activeLabel etc.) to
 * a chart's `onClick` prop — it's now a plain DOM MouseEvent, since
 * hit-testing moved into an internal Redux store exposed via hooks instead.
 * `useActiveTooltipLabel` is the replacement, but it only works inside the
 * chart's own React context, so this invisible helper — rendered as a
 * child of <AreaChart> — mirrors the hook's value into a ref the click
 * handler (attached to the chart itself, outside that context) can read.
 */
function ActiveLabelTracker({
  onChange,
}: {
  onChange: (label: string | number | undefined) => void
}) {
  const label = useActiveTooltipLabel()
  useEffect(() => {
    onChange(label)
  }, [label, onChange])
  return null
}

export default function Dashboard() {
  const [mode, setMode] = useState<'average' | 'real'>('real')
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [bucketId, setBucketId] = useState<string>('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)

  const year = parseInt(month.slice(0, 4), 10)
  const monthName = new Date(`${month}-01T00:00:00`).toLocaleString(undefined, { month: 'long' })

  // Clear category filter when main controls change
  const handleModeChange = useCallback((m: 'average' | 'real') => {
    setMode(m); setSelectedCategory(null)
  }, [])
  const handleMonthChange = useCallback((m: string) => {
    setMonth(m); setSelectedCategory(null)
  }, [])
  const handleBucketChange = useCallback((id: string) => {
    setBucketId(id); setSelectedCategory(null)
  }, [])

  // ── Data fetching ─────────────────────────────────────────────────────────
  const { data: buckets = [] } = useQuery({
    queryKey: ['buckets'],
    queryFn: bucketsApi.list,
  })

  const summaryQuery = useQuery({
    queryKey: ['dashboard', mode, month, bucketId],
    queryFn: () =>
      dashboardApi.getSummary({ mode, month, bucket_id: bucketId || undefined }),
    placeholderData: keepPreviousData,
  })
  const { data: summary } = summaryQuery

  const yearlyQuery = useQuery({
    queryKey: ['dashboard-yearly', year, bucketId],
    queryFn: () =>
      dashboardApi.getYearlySummary({ year, bucket_id: bucketId || undefined }),
    placeholderData: keepPreviousData,
  })
  const { data: yearly } = yearlyQuery

  // Label of the selected month for the reference line ("Jan", "Feb", …)
  const selectedMonthLabel = yearly?.months.find((m) => m.month === month)?.label
  const peakMonth = yearly?.months.reduce<MonthTotal | null>(
    (best, m) => (!best || m.total > best.total ? m : best),
    null,
  )
  const yearlyLabel =
    peakMonth && peakMonth.total > 0
      ? `Real costs for ${year}: peak in ${peakMonth.label} at ${fmtEur(peakMonth.total)}`
      : `Real costs for ${year}`

  // Kept in sync by <ActiveLabelTracker>; read by the chart's onClick handler.
  const activeLabelRef = useRef<string | number | undefined>(undefined)

  return (
    <div className="space-y-6">
      {/* ── Controls ──────────────────────────────────────────────────────── */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-4">
          <SegmentedControl
            label="Cost mode"
            value={mode}
            options={MODE_OPTIONS}
            onChange={handleModeChange}
          />

          <MonthPicker value={month} onChange={handleMonthChange} />

          <div className="flex items-center gap-2">
            <Filter size={16} className="text-gray-500" aria-hidden="true" />
            <select
              aria-label="Bucket"
              value={bucketId}
              onChange={(e) => handleBucketChange(e.target.value)}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white"
            >
              <option value="">All buckets</option>
              {buckets.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>

          {summaryQuery.isFetching && !summaryQuery.isPending && (
            <span role="status" className="text-xs text-gray-500">Updating…</span>
          )}
        </div>
        <p className="text-xs text-gray-500">
          {mode === 'average'
            ? 'Average monthly converts each subscription to a monthly equivalent.'
            : `Real monthly counts only the charges due in ${monthName}.`}
        </p>
      </div>

      {summaryQuery.isPending ? (
        <div role="status" className="text-gray-500 py-12 text-center">Loading…</div>
      ) : summaryQuery.isError ? (
        <QueryError what="this month’s spending" onRetry={() => summaryQuery.refetch()} />
      ) : summary ? (
        <>
          {/* ── Total card ──────────────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 flex items-center gap-4">
            <div className="bg-blue-50 rounded-xl p-3">
              <TrendingUp size={28} className="text-blue-600" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm text-gray-500 mb-0.5">
                {mode === 'average' ? 'Average monthly spend' : `Real spend in ${monthName}`}
              </p>
              <p className="text-3xl font-bold text-gray-900">
                <CurrencyDisplay amount={summary.total_monthly} currency="EUR" />
              </p>
            </div>
          </div>

          {summary.subscriptions.length === 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 py-10 text-center">
              <p className="text-sm text-gray-500">
                {mode === 'average'
                  ? 'No subscriptions to show yet.'
                  : `No charges due in ${monthName}.`}
              </p>
            </div>
          )}

          {/* ── Yearly overview chart ────────────────────────────────────── */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center justify-between mb-1 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays size={16} className="text-blue-500" aria-hidden="true" />
                <h2 className="text-base font-semibold text-gray-800">
                  Real costs · {year}
                </h2>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-gray-500">
                  <span className="w-2 h-2 rounded-full bg-blue-500" aria-hidden="true" />
                  Baseline
                </span>
                <span className="inline-flex items-center gap-1.5 text-gray-500">
                  <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
                  On top
                </span>
              </div>
            </div>
            <p className="text-xs text-gray-500 mb-5">
              Baseline is recurring monthly spend; on-top is non-monthly charges landing that month.
            </p>

            {yearlyQuery.isPending ? (
              <div role="status" className="h-48 flex items-center justify-center text-gray-500 text-sm">
                Loading…
              </div>
            ) : yearlyQuery.isError ? (
              <QueryError what="the yearly overview" onRetry={() => yearlyQuery.refetch()} />
            ) : yearly ? (
              <>
              <div role="img" aria-label={yearlyLabel}>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart
                  data={yearly.months}
                  margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                  className="cursor-pointer outline-none"
                  onClick={() => {
                    const label = activeLabelRef.current
                    const targetMonth = yearly.months.find((mo) => mo.label === label)?.month
                    if (targetMonth) handleMonthChange(targetMonth)
                  }}
                >
                  <ActiveLabelTracker onChange={(l) => { activeLabelRef.current = l }} />
                  <defs>
                    <linearGradient id="baselineGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
                    </linearGradient>
                    <linearGradient id="onTopGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />

                  <XAxis
                    dataKey="label"
                    interval={0}
                    axisLine={false}
                    tickLine={false}
                    tick={(props: unknown) => {
                      const { x, y, payload } = props as { x: number; y: number; payload: { value: string } }
                      const targetMonth = yearly.months.find((mo) => mo.label === payload.value)?.month
                      const isSelected = payload.value === selectedMonthLabel
                      return (
                        <text
                          x={x} y={y} dy={12}
                          textAnchor="middle"
                          fontSize={12}
                          fill={isSelected ? '#2563eb' : '#6b7280'}
                          fontWeight={isSelected ? 600 : 400}
                          style={{ cursor: 'pointer', userSelect: 'none' }}
                          onClick={(e) => {
                            // Stop this precise tick-based selection from also
                            // bubbling to the chart's own onClick, which uses
                            // the hover-tracked active label — that label
                            // isn't reliably in sync with the axis row (it
                            // tracks the plot area), so letting both fire
                            // could overwrite this correct value with a stale
                            // one.
                            e.stopPropagation()
                            if (targetMonth) handleMonthChange(targetMonth)
                          }}
                        >
                          {payload.value}
                        </text>
                      )
                    }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => fmtEurCompact.format(v)}
                    width={56}
                  />

                  <Tooltip
                    formatter={(value, name) => [
                      fmtEur(Number(value)),
                      name === 'baseline' ? 'Baseline' : name === 'on_top' ? 'On top' : 'Total',
                    ]}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #e5e7eb',
                      fontSize: 13,
                    }}
                  />

                  {/* Vertical marker for the currently selected month */}
                  {selectedMonthLabel && (
                    <ReferenceLine
                      x={selectedMonthLabel}
                      stroke="#2563eb"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />
                  )}

                  <Area
                    type="monotone"
                    dataKey="baseline"
                    stackId="1"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    fill="url(#baselineGradient)"
                    activeDot={{ r: 5, fill: '#2563eb', stroke: '#fff', strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="on_top"
                    stackId="1"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    fill="url(#onTopGradient)"
                    activeDot={{ r: 5, fill: '#d97706', stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
              </div>
              <div role="group" aria-label="Select month" className="grid grid-cols-6 sm:grid-cols-12 gap-1 mt-4">
                {yearly.months.map((mo) => (
                  <button
                    key={mo.month}
                    type="button"
                    aria-pressed={mo.month === month}
                    onClick={() => handleMonthChange(mo.month)}
                    className={`text-xs py-1.5 rounded-md font-medium transition ${
                      mo.month === month
                        ? 'bg-blue-600 text-white'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {mo.label}
                  </button>
                ))}
              </div>
              </>
            ) : null}
          </div>

          {/* ── Category breakdown chart ─────────────────────────────────── */}
          {summary.by_category.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-gray-800">By category</h2>
                {selectedCategory && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(null)}
                    aria-label={`Clear category filter: ${selectedCategory}`}
                    className="flex items-center gap-1 text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded-full px-3 py-1 hover:bg-blue-100 transition"
                  >
                    {selectedCategory}
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </div>
              <div
                role="img"
                aria-label={`Spend by category: ${summary.by_category
                  .map((c) => `${c.category} ${fmtEur(c.total)}`)
                  .join(', ')}`}
              >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={summary.by_category}
                  layout="vertical"
                  style={{ cursor: 'pointer' }}
                >
                  <XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={(v: number) => fmtEurCompact.format(v)} />
                  <YAxis
                    dataKey="category"
                    type="category"
                    width={100}
                    tick={({ x, y, payload }) => (
                      <text
                        x={x}
                        y={y}
                        dy={4}
                        textAnchor="end"
                        fontSize={12}
                        fill={payload.value === selectedCategory ? '#2563eb' : '#6b7280'}
                        fontWeight={payload.value === selectedCategory ? 600 : 400}
                        style={{ cursor: 'pointer' }}
                        onClick={() =>
                          setSelectedCategory(
                            selectedCategory === payload.value ? null : payload.value,
                          )
                        }
                      >
                        <title>{payload.value}</title>
                        {shortLabel(payload.value)}
                      </text>
                    )}
                  />
                  <Tooltip
                    formatter={(value) => fmtEur(Number(value))}
                  />
                  <Bar
                    dataKey="total"
                    radius={[0, 6, 6, 0]}
                    onClick={(data: unknown) => {
                      const cat = (data as { category?: string })?.category
                      if (cat) setSelectedCategory(selectedCategory === cat ? null : cat)
                    }}
                  >
                    {summary.by_category.map((entry, i) => (
                      <Cell
                        key={entry.category || i}
                        fill={colorFor(entry.category)}
                        opacity={
                          selectedCategory === null || selectedCategory === entry.category
                            ? 1
                            : 0.3
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* ── Subscription table ───────────────────────────────────────── */}
          {summary.subscriptions.length > 0 &&
            (() => {
              const visible = selectedCategory
                ? summary.subscriptions.filter((s) => s.category === selectedCategory)
                : summary.subscriptions
              if (visible.length === 0) return null

              const baselineTotal = visible
                .filter((s) => s.is_baseline)
                .reduce((sum, s) => sum + s.monthly_amount, 0)
              const onTopTotal = visible
                .filter((s) => !s.is_baseline)
                .reduce((sum, s) => sum + s.monthly_amount, 0)

              const columns: Column<SubscriptionSummaryItem>[] = [
                {
                  key: 'name',
                  label: 'Name',
                  render: (s) => (
                    <span className="inline-flex items-center gap-1.5">
                      {s.kind === 'insurance' && (
                        <Shield size={13} className="text-blue-500 shrink-0" aria-hidden="true" />
                      )}
                      {s.name}
                    </span>
                  ),
                },
                {
                  key: 'recurring_interval',
                  label: 'Interval',
                  render: (s) => <IntervalBadge interval={s.recurring_interval} />,
                },
                {
                  key: 'is_baseline',
                  label: 'Type',
                  render: (s) => (
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full border ${
                        s.is_baseline
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {s.is_baseline ? 'Baseline' : 'On top'}
                    </span>
                  ),
                },
                {
                  key: 'monthly_amount',
                  label: 'Monthly amount',
                  render: (s) => (
                    <span className="font-medium">
                      <CurrencyDisplay amount={s.monthly_amount} currency={s.currency} />
                    </span>
                  ),
                },
              ]

              return (
                <div className="bg-white rounded-2xl border border-gray-200 p-6">
                  <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                    <h2 className="text-base font-semibold text-gray-800">
                      Subscriptions
                      {selectedCategory && (
                        <span className="ml-2 text-sm font-normal text-gray-500">
                          — {selectedCategory}
                        </span>
                      )}
                    </h2>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-gray-500">
                        <span className="w-2 h-2 rounded-full bg-blue-500" aria-hidden="true" />
                        Baseline: {fmtEur(baselineTotal)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-gray-500">
                        <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
                        On top: {fmtEur(onTopTotal)}
                      </span>
                    </div>
                  </div>
                  <SortableTable
                    columns={columns}
                    data={visible}
                    rowKey={(s) => `${s.kind}:${s.id ?? `${s.name}:${s.category}:${s.monthly_amount}`}`}
                    defaultSort={{ key: 'name', dir: 'asc' }}
                  />
                </div>
              )
            })()}
        </>
      ) : null}
    </div>
  )
}
