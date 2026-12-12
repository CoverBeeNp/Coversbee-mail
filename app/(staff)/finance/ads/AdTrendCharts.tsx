'use client'

import { useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts'
import type { Bucket, TrendUnit } from '@/lib/ads/adInsights'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART } from '@/lib/chartTheme'
import { formatAmount, formatCount, formatUsd } from '@/lib/format'

type Measure = 'revenue' | 'orders' | 'conversations' | 'newCustomers'

const MEASURES: { key: Measure; label: string }[] = [
  { key: 'revenue', label: 'Sales' },
  { key: 'orders', label: 'Orders' },
  { key: 'conversations', label: 'Conversations' },
  { key: 'newCustomers', label: 'New customers' },
]

function shortLabel(start: string, unit: TrendUnit): string {
  if (unit === 'month') {
    const [year, month] = start.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' })
  }
  return new Date(`${start}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function longLabel(start: string, unit: TrendUnit): string {
  const date = new Date(`${start}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return unit === 'week' ? `Week of ${date}` : date
}

type Datum = Bucket & { label: string; title: string; otherOrders: number }
type TooltipRow = { label: string; value: (d: Datum) => string }

const SALES_ROWS: TooltipRow[] = [
  { label: 'Sales', value: (d) => formatAmount(d.revenue) },
  { label: 'Orders', value: (d) => formatCount(d.orders) },
  { label: 'Conversations', value: (d) => formatCount(d.conversations) },
  { label: 'New customers', value: (d) => formatCount(d.newCustomers) },
]

const ORDER_ROWS: TooltipRow[] = [
  { label: 'Website', value: (d) => formatCount(d.websiteOrders) },
  { label: 'Entered by staff', value: (d) => formatCount(d.staffOrders) },
  { label: 'Other', value: (d) => formatCount(d.otherOrders) },
  { label: 'All orders', value: (d) => formatCount(d.orders) },
]

function ChartTooltip({
  active,
  payload,
  rows,
}: {
  active?: boolean
  payload?: { payload: Datum }[]
  rows: TooltipRow[]
}) {
  if (!active || !payload?.length) return null
  const datum = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-ink">{datum.title}</p>
      {rows.map((row) => (
        <p key={row.label} className="text-ink-soft">
          {row.label}: <span className="tabular-nums">{row.value(datum)}</span>
        </p>
      ))}
    </div>
  )
}

// Two charts on the same time axis instead of one chart with two scales:
// dollars of ad spend above, the chosen sales measure below. Hovering one
// highlights the same week in the other.
export function AdTrendCharts({ data, unit }: { data: Bucket[]; unit: TrendUnit }) {
  const [measure, setMeasure] = useState<Measure>('revenue')
  const rows: Datum[] = data.map((bucket) => ({
    ...bucket,
    label: shortLabel(bucket.start, unit),
    title: unit === 'month' ? shortLabel(bucket.start, unit) : longLabel(bucket.start, unit),
    otherOrders: Math.max(0, bucket.orders - bucket.websiteOrders - bucket.staffOrders),
  }))
  const unitWord = unit === 'day' ? 'day' : unit === 'week' ? 'week' : 'month'
  const xAxis = (
    <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} minTickGap={16} />
  )

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Ad spend and sales by {unitWord}</h2>
        <div className="inline-flex rounded-full border border-line p-0.5 text-xs" role="tablist" aria-label="Lower chart shows">
          {MEASURES.map((option) => (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={measure === option.key}
              onClick={() => setMeasure(option.key)}
              className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                measure === option.key ? 'bg-ink text-gold' : 'text-muted hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1 text-xs text-muted">Ad spend (USD)</p>
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={rows} syncId="ads-trend" margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {xAxis}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={70} tickFormatter={(v: number) => `$${v}`} />
            <Tooltip
              cursor={{ fill: CHART.grid, fillOpacity: 0.5 }}
              content={
                <ChartTooltip
                  rows={[
                    { label: 'Ad spend', value: (d) => formatUsd(d.adSpend) },
                    { label: 'Conversations', value: (d) => formatCount(d.conversations) },
                  ]}
                />
              }
            />
            <Bar isAnimationActive={false} dataKey="adSpend" name="Ad spend" fill={CHART.ads} radius={BAR_RADIUS_TOP} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div>
        <p className="mb-1 text-xs text-muted">
          {measure === 'revenue' ? 'Sales (Rs)' : MEASURES.find((m) => m.key === measure)!.label}
        </p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={rows} syncId="ads-trend" margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {xAxis}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={70} allowDecimals={false} tickFormatter={(v: number) => v.toLocaleString()} />
            <Tooltip
              cursor={{ fill: CHART.grid, fillOpacity: 0.5 }}
              content={<ChartTooltip rows={measure === 'orders' ? ORDER_ROWS : SALES_ROWS} />}
            />
            {/* The chart only finds its marks as direct children or in arrays,
                not inside fragments. */}
            {measure === 'orders'
              ? [
                  <Legend key="legend" />,
                  <Bar key="website" isAnimationActive={false} dataKey="websiteOrders" name="Website" stackId="orders" fill={CHART.revenue} stroke={CHART.surface} strokeWidth={2} />,
                  <Bar key="staff" isAnimationActive={false} dataKey="staffOrders" name="Entered by staff" stackId="orders" fill={CHART.profit} stroke={CHART.surface} strokeWidth={2} />,
                  <Bar key="other" isAnimationActive={false} dataKey="otherOrders" name="Other" stackId="orders" fill={CHART.expenses} stroke={CHART.surface} strokeWidth={2} radius={BAR_RADIUS_TOP} />,
                ]
              : (
                  <Bar
                    isAnimationActive={false}
                    dataKey={measure}
                    name={MEASURES.find((m) => m.key === measure)!.label}
                    fill={measure === 'conversations' ? CHART.ads : CHART.revenue}
                    radius={BAR_RADIUS_TOP}
                  />
                )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {unit === 'day' && (
        <p className="text-xs text-muted">
          The Instagram boost account counts its days in US Central time, so a day&apos;s ad spend can show a day before or after the orders it brought.
        </p>
      )}
    </section>
  )
}
