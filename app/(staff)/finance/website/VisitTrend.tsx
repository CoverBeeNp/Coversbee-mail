'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TrendPoint } from '@/lib/website/traffic'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatCount, formatPeriod, formatShort } from '@/lib/format'
import { CHART_CURSOR, ChartCard, ChartTip } from '../../charts/parts'

// Visits run to hundreds and orders to a handful, so each has its own chart on
// the same days instead of sharing one with two scales.
export function VisitTrend({ unit, points, withOrders }: { unit: 'day' | 'week'; points: TrendPoint[]; withOrders: boolean }) {
  const title = (point: TrendPoint) => (unit === 'week' ? `Week of ${formatPeriod(point.start)}` : formatPeriod(point.start))
  const chart = (key: 'visits' | 'orders', label: string, height: number, hideAxis: boolean) => (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={points} syncId="website-trend" margin={{ left: 0, right: 8, bottom: hideAxis ? 8 : 0 }}>
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis dataKey="start" hide={hideAxis} tickFormatter={formatPeriod} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} minTickGap={16} />
        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} allowDecimals={false} tickFormatter={formatShort} />
        <Tooltip cursor={CHART_CURSOR} content={<ChartTip<TrendPoint> title={title} rows={(point) => [{ label, value: formatCount(point[key]), color: CHART.count }]} />} />
        <Bar isAnimationActive={false} dataKey={key} fill={CHART.count} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />
      </BarChart>
    </ResponsiveContainer>
  )
  return (
    <ChartCard
      title={`Visits${withOrders ? ' and website orders' : ''} by ${unit}`}
      table={{
        columns: [unit === 'week' ? 'Week of' : 'Day', 'Visits', ...(withOrders ? ['Website orders'] : [])],
        rows: [...points].reverse().map((point) => [formatPeriod(point.start), formatCount(point.visits), ...(withOrders ? [formatCount(point.orders)] : [])]),
      }}
    >
      <p className="mb-1 text-sm text-ink-soft">Visits</p>
      {chart('visits', 'Visits', 200, withOrders)}
      {withOrders && <p className="mb-1 mt-3 text-sm text-ink-soft">Website orders</p>}
      {withOrders && chart('orders', 'Website orders', 130, false)}
    </ChartCard>
  )
}
