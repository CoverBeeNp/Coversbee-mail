'use client'

import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ratio, type Bucket, type TrendUnit } from '@/lib/ads/adInsights'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatAmount, formatCount, formatPeriod, formatRupees, formatShort, formatUsd } from '@/lib/format'
import { CHART_CURSOR, ChartCard, ChartLegend, ChartTip, Choice } from '../../charts/parts'

type Measure = 'revenue' | 'orders' | 'conversations' | 'newCustomers'

const MEASURES: { key: Measure; label: string }[] = [
  { key: 'revenue', label: 'Sales' },
  { key: 'orders', label: 'Orders' },
  { key: 'conversations', label: 'Conversations' },
  { key: 'newCustomers', label: 'New customers' },
]
const MEASURE_COLOR: Record<Measure, string> = { revenue: CHART.revenue, orders: CHART.count, conversations: CHART.ads, newCustomers: CHART.count }

function periodTitle(start: string, unit: TrendUnit): string {
  return unit === 'week' ? `Week of ${formatPeriod(start)}` : formatPeriod(start)
}

type Datum = Bucket & { otherOrders: number }

// Two charts on the same time axis instead of one chart with two scales:
// dollars of ad spend above, the chosen sales measure below. Hovering one
// highlights the same week in the other.
export function AdTrendCharts({ data, unit }: { data: Bucket[]; unit: TrendUnit }) {
  const [measure, setMeasure] = useState<Measure>('revenue')
  const rows: Datum[] = data.map((bucket) => ({ ...bucket, otherOrders: Math.max(0, bucket.orders - bucket.websiteOrders - bucket.staffOrders) }))
  const axis = (hide = false) => <XAxis dataKey="start" hide={hide} tickFormatter={formatPeriod} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} minTickGap={16} />
  const tip = (d: Datum) =>
    measure === 'orders'
      ? [
          { label: 'Website', value: formatCount(d.websiteOrders), color: CHART.count },
          { label: 'Entered by staff', value: formatCount(d.staffOrders), color: CHART.countMid },
          { label: 'Other', value: formatCount(d.otherOrders), color: CHART.countLight },
          { label: 'All orders', value: formatCount(d.orders) },
        ]
      : [{ label: MEASURES.find((m) => m.key === measure)!.label, value: measure === 'revenue' ? formatRupees(d.revenue) : formatCount(d[measure]), color: MEASURE_COLOR[measure] }]

  return (
    <ChartCard
      title={`Ad spend and sales by ${unit}`}
      takeaway={unit === 'day' && "The Instagram boost account counts its days in US Central time, so a day's ad spend can show a day before or after the orders it brought."}
      controls={<Choice label="Lower chart shows" options={MEASURES} value={measure} onChange={setMeasure} />}
      table={{
        columns: [unit === 'day' ? 'Day' : unit === 'week' ? 'Week of' : 'Month', 'Ad spend', 'Sales (Rs)', 'Orders', 'Conversations', 'New customers'],
        rows: [...rows].reverse().map((d) => [formatPeriod(d.start), formatUsd(d.adSpend), formatAmount(d.revenue), formatCount(d.orders), formatCount(d.conversations), formatCount(d.newCustomers)]),
      }}
    >
      <p className="mb-1 text-sm text-ink-soft">Ad spend, in dollars</p>
      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={rows} syncId="ads-trend" margin={{ left: 0, right: 8, bottom: 8 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          {axis(true)}
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => `$${v}`} />
          <Tooltip cursor={CHART_CURSOR} content={<ChartTip<Datum> title={(d) => periodTitle(d.start, unit)} rows={(d) => [{ label: 'Ad spend', value: formatUsd(d.adSpend), color: CHART.ads }]} />} />
          <Bar isAnimationActive={false} dataKey="adSpend" fill={CHART.ads} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />
        </BarChart>
      </ResponsiveContainer>
      <p className="mb-1 mt-3 text-sm text-ink-soft">{measure === 'revenue' ? 'Sales, in rupees' : MEASURES.find((m) => m.key === measure)!.label}</p>
      {measure === 'orders' && <ChartLegend series={[{ label: 'Website', color: CHART.count }, { label: 'Entered by staff', color: CHART.countMid }, { label: 'Other', color: CHART.countLight }]} />}
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={rows} syncId="ads-trend" margin={{ left: 0, right: 8 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          {axis()}
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={48} allowDecimals={false} tickFormatter={formatShort} />
          <Tooltip cursor={CHART_CURSOR} content={<ChartTip<Datum> title={(d) => periodTitle(d.start, unit)} rows={tip} />} />
          {/* The chart only finds its marks as direct children or in arrays, not
              inside fragments. */}
          {measure === 'orders'
            ? (['websiteOrders', 'staffOrders', 'otherOrders'] as const).map((key, i) => (
                <Bar key={key} isAnimationActive={false} dataKey={key} stackId="orders" fill={[CHART.count, CHART.countMid, CHART.countLight][i]} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
              ))
            : <Bar isAnimationActive={false} dataKey={measure} fill={MEASURE_COLOR[measure]} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

type Per = 'conversations' | 'orders' | 'newCustomers'
const PER: { key: Per; label: string; one: string }[] = [
  { key: 'conversations', label: 'Conversation', one: 'conversation' },
  { key: 'orders', label: 'Order', one: 'order' },
  { key: 'newCustomers', label: 'New customer', one: 'new customer' },
]
type CostDatum = { start: string; cost: number | null; adSpend: number; count: number }

// Whether ads are getting dearer: dollars of spend for each one brought in.
export function AdCostChart({ data, unit }: { data: Bucket[]; unit: TrendUnit }) {
  const [per, setPer] = useState<Per>('conversations')
  const { one } = PER.find((p) => p.key === per)!
  const rows: CostDatum[] = data.map((d) => ({ start: d.start, cost: d.adSpend > 0 ? ratio(d.adSpend, d[per]) : null, adSpend: d.adSpend, count: d[per] }))
  const known = rows.filter((row) => row.cost !== null)
  const cheapest = known.reduce<CostDatum | null>((low, row) => (!low || row.cost! < low.cost! ? row : low), null)
  const last = known.at(-1)
  return (
    <ChartCard
      title={`Ad cost per ${one}, by ${unit}`}
      takeaway={last && cheapest && (last === cheapest
        ? `${formatUsd(last.cost!)} in the latest ${unit}, the lowest so far. Lower is better.`
        : `${formatUsd(last.cost!)} in the latest ${unit}. The lowest was ${formatUsd(cheapest.cost!)}, ${unit === 'week' ? 'the week of' : unit === 'day' ? 'on' : 'in'} ${formatPeriod(cheapest.start)}. Lower is better.`)}
      controls={<Choice label="Cost per" options={PER} value={per} onChange={setPer} />}
      empty={known.length < 2 && 'Pick more days to see how the cost changes.'}
      table={{ columns: [unit === 'month' ? 'Month' : unit === 'week' ? 'Week of' : 'Day', 'Ad spend', 'Count', 'Cost each'], rows: [...rows].reverse().map((d) => [formatPeriod(d.start), formatUsd(d.adSpend), formatCount(d.count), d.cost === null ? '—' : formatUsd(d.cost)]) }}
    >
      <ResponsiveContainer width="100%" height={400}>
        <LineChart data={rows} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="start" tickFormatter={formatPeriod} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} minTickGap={16} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={52} tickFormatter={formatUsd} />
          <Tooltip
            cursor={{ stroke: CHART.axis }}
            content={<ChartTip<CostDatum> title={(d) => periodTitle(d.start, unit)} rows={(d) => [
              { label: `Per ${one}`, value: d.cost === null ? '—' : formatUsd(d.cost), color: CHART.ads },
              { label: 'Ad spend', value: formatUsd(d.adSpend) },
            ]} />}
          />
          <Line isAnimationActive={false} type="linear" dataKey="cost" stroke={CHART.ads} strokeWidth={2} dot={{ r: 3, fill: CHART.ads, strokeWidth: 0 }} activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}
