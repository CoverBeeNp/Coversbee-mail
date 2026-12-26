'use client'

import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { CustomerMix } from '@/lib/analytics/customerMix'
import type { MonthlySummary } from '@/lib/analytics/monthly'
import { HOURS_PER_BLOCK, type Basket, type BasketMonth, type DistrictSales, type OrderTimes } from '@/lib/analytics/orderPatterns'
import { seasonality, type SeasonalityRow } from '@/lib/analytics/seasonality'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatAmount, formatMonth, formatPercent, formatRupees, formatShort } from '@/lib/format'
import { CHART_CURSOR, ChartCard, ChartLegend, ChartTip, Choice } from '../charts/parts'
import { NepalMap } from './NepalMap'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ALL_YEARS = 'all'

type CustomerMonth = CustomerMix['months'][number]
type SeasonDatum = SeasonalityRow & { label: string }

function hour(h: number): string {
  const inDay = h % 24
  return `${inDay % 12 || 12}${inDay < 12 ? 'am' : 'pm'}`
}

function blockLabel(block: number): string {
  return `${hour(block * HOURS_PER_BLOCK)} to ${hour((block + 1) * HOURS_PER_BLOCK)}`
}

export function CustomerSection({
  customers,
  places,
  times,
  basket,
  monthly,
}: {
  customers: CustomerMix
  places: DistrictSales
  times: OrderTimes
  basket: Basket
  monthly: MonthlySummary[]
}) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard
        title="New and returning customers"
        takeaway={`${formatPercent(customers.returningPercent)} of buyers in a month had bought before.`}
        empty={customers.months.length === 0 && 'No customers in these dates.'}
        table={{ columns: ['Month', 'New', 'Returning'], rows: [...customers.months].reverse().map((m) => [formatMonth(m.month), m.newCustomers, m.returningCustomers]) }}
      >
        <ChartLegend series={[{ label: 'Returning', color: CHART.count }, { label: 'New', color: CHART.countLight }]} />
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={customers.months} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={16} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTip<CustomerMonth> title={(m) => formatMonth(m.month)} rows={(m) => [
                { label: 'Returning', value: String(m.returningCustomers), color: CHART.count },
                { label: 'New', value: String(m.newCustomers), color: CHART.countLight },
              ]} />}
            />
            <Bar isAnimationActive={false} dataKey="returningCustomers" stackId="c" fill={CHART.count} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
            <Bar isAnimationActive={false} dataKey="newCustomers" stackId="c" fill={CHART.countLight} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Average order value"
        takeaway={basket.averageOrder !== null && `${formatRupees(Math.round(basket.averageOrder))} an order, without delivery. ${formatPercent(basket.severalPercent)} of orders have more than one item.`}
        empty={basket.months.length === 0 && 'No orders in these dates.'}
        table={{ columns: ['Month', 'Orders', 'Average (Rs)'], rows: [...basket.months].reverse().map((m) => [formatMonth(m.month), m.orders, formatAmount(Math.round(m.averageOrder))]) }}
      >
        <ResponsiveContainer width="100%" height={288}>
          <LineChart data={basket.months} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={16} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatAmount(v)} width={48} />
            <Tooltip
              cursor={{ stroke: CHART.axis }}
              content={<ChartTip<BasketMonth> title={(m) => formatMonth(m.month)} rows={(m) => [
                { label: 'Average order', value: formatRupees(Math.round(m.averageOrder)), color: CHART.revenue },
                { label: 'Orders', value: String(m.orders) },
              ]} />}
            />
            <Line isAnimationActive={false} type="linear" dataKey="averageOrder" stroke={CHART.revenue} strokeWidth={2} dot={basket.months.length < 2} activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <NepalMap sales={places} />

      <OrderTimesCard times={times} />
      <SeasonCard monthly={monthly} />
    </div>
  )
}

// Darker means more orders. One neutral colour, from the paper to ink.
function OrderTimesCard({ times }: { times: OrderTimes }) {
  const [picked, setPicked] = useState<{ weekday: number; block: number } | null>(null)
  const shown = picked ?? times.busiest
  const blocks = times.counts[0].map((_, block) => block)
  return (
    <ChartCard
      title="When orders are entered"
      takeaway="Nepal time. Staff enter most orders by hand, so this is when they were entered, close to when customers message."
      empty={times.total === 0 && 'No orders in these dates.'}
      table={{ columns: ['Time', ...WEEKDAYS.map((d) => d.slice(0, 3))], rows: blocks.map((block) => [blockLabel(block), ...times.counts.map((row) => row[block])]) }}
    >
      {shown && (
        <p className="mb-3 text-sm text-ink-soft" aria-live="polite">
          {picked ? '' : 'Busiest: '}{WEEKDAYS[shown.weekday]}, {blockLabel(shown.block)}: <span className="font-semibold text-ink">{times.counts[shown.weekday][shown.block]} orders</span>
        </p>
      )}
      <div className="grid grid-cols-[2rem_repeat(12,minmax(0,1fr))] gap-0.5" onPointerLeave={() => setPicked(null)}>
        {times.counts.map((row, weekday) => [
          <span key={`d${weekday}`} aria-hidden className="self-center text-xs text-muted">{WEEKDAYS[weekday].slice(0, 3)}</span>,
          ...row.map((count, block) => (
            <span
              key={`${weekday}-${block}`}
              aria-hidden
              onPointerEnter={() => setPicked({ weekday, block })}
              onPointerDown={() => setPicked({ weekday, block })}
              className="h-7 rounded-sm outline-gold-dark hover:outline-2"
              style={{ backgroundColor: `color-mix(in oklab, ${CHART.count} ${Math.round((count / times.max) * 100)}%, ${CHART.grid})` }}
            />
          )),
        ])}
        <span />
        {blocks.map((block) => <span key={block} aria-hidden className="text-xs text-muted">{block % 3 === 0 ? hour(block * HOURS_PER_BLOCK) : ''}</span>)}
      </div>
      <p className="mt-2 flex items-center gap-2 text-xs text-muted">
        0
        <span aria-hidden className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(in oklab to right, ${CHART.grid}, ${CHART.count})` }} />
        {times.max} orders
      </p>
    </ChartCard>
  )
}

function SeasonCard({ monthly }: { monthly: MonthlySummary[] }) {
  const [metric, setMetric] = useState<'revenue' | 'unitsSold'>('revenue')
  const [year, setYear] = useState(ALL_YEARS)
  const years = useMemo(() => [...new Set(monthly.map((m) => m.month.slice(0, 4)))].sort().reverse(), [monthly])
  const data: SeasonDatum[] = useMemo(
    () => seasonality(year === ALL_YEARS ? monthly : monthly.filter((m) => m.month.startsWith(year)), metric).map((row) => ({ ...row, label: MONTHS[row.calendarMonth - 1] })),
    [monthly, metric, year]
  )
  const money = metric === 'revenue'
  const mixed = year === ALL_YEARS && data.some((row) => row.years.length > 1) && data.some((row) => row.years.length === 1)
  const show = (value: number) => (money ? formatRupees(Math.round(value)) : `${formatAmount(value)} units`)
  return (
    <ChartCard
      title="Months of the year"
      takeaway="An average month, so busy and quiet seasons stand out."
      controls={
        <>
          <select aria-label="Year" className="field-input w-28" value={year} onChange={(e) => setYear(e.target.value)}>
            <option value={ALL_YEARS}>All years</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <Choice label="Measure" options={[{ key: 'revenue', label: 'Revenue' }, { key: 'unitsSold', label: 'Units' }]} value={metric} onChange={setMetric} />
        </>
      }
      empty={monthly.length === 0 && 'Not enough orders yet to see a pattern.'}
      table={{ columns: ['Month', money ? 'Average revenue' : 'Average units', 'Years'], rows: data.map((row) => [row.label, formatAmount(Math.round(row.average)), row.years.join(', ') || '—']) }}
    >
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ left: 0, right: 8 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />
          <Tooltip cursor={CHART_CURSOR} content={<ChartTip<SeasonDatum> title={(row) => row.label} rows={(row) => [
            { label: row.years.length > 1 ? `Average of ${row.years.join(', ')}` : row.years.length === 1 ? `${row.years[0]} only` : 'No data', value: show(row.average) },
          ]} />} />
          <Bar isAnimationActive={false} dataKey="average" fill={money ? CHART.revenue : CHART.count} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR}>
            {data.map((row) => <Cell key={row.label} fillOpacity={!mixed || row.years.length > 1 ? 1 : 0.4} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {mixed && <p className="mt-2 text-xs text-muted">Lighter bars have one year of figures so far.</p>}
    </ChartCard>
  )
}
