'use client'

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DeliverySpeed } from '@/lib/analytics/deliverySpeed'
import type { ReturnsSummary } from '@/lib/analytics/returns'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatDays, formatMonth, formatPercent } from '@/lib/format'
import { CHART_CURSOR, ChartCard, ChartLegend, ChartTip } from '../charts/parts'

type LostMonth = ReturnsSummary['months'][number]
type DeliveryMonth = DeliverySpeed['months'][number]

function lostShare(m: LostMonth): string {
  return formatPercent(m.orders === 0 ? 0 : ((m.cancelled + m.returned) / m.orders) * 100)
}

export function DeliverySection({ returns, delivery }: { returns: ReturnsSummary; delivery: DeliverySpeed }) {
  const monthAxis = <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={16} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard
        title="Cancelled and returned orders"
        takeaway={`${returns.cancelled + returns.returned} of ${returns.orders.toLocaleString()} orders, or ${formatPercent(returns.lostPercent)}.`}
        empty={returns.cancelled + returns.returned === 0 && 'No cancelled or returned orders in these dates.'}
        table={{ columns: ['Month', 'Orders', 'Cancelled', 'Returned', 'Share lost'], rows: [...returns.months].reverse().map((m) => [formatMonth(m.month), m.orders, m.cancelled, m.returned, lostShare(m)]) }}
      >
        <ChartLegend series={[{ label: 'Returned', color: CHART.loss }, { label: 'Cancelled', color: CHART.lossLight }]} />
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={returns.months} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {monthAxis}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTip<LostMonth> title={(m) => formatMonth(m.month)} rows={(m) => [
                { label: 'Returned', value: String(m.returned), color: CHART.loss },
                { label: 'Cancelled', value: String(m.cancelled), color: CHART.lossLight },
                { label: 'Share of orders', value: lostShare(m) },
              ]} />}
            />
            <Bar isAnimationActive={false} dataKey="returned" stackId="lost" fill={CHART.loss} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
            <Bar isAnimationActive={false} dataKey="cancelled" stackId="lost" fill={CHART.lossLight} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Typical delivery time"
        takeaway={`Half of orders arrive within ${formatDays(delivery.medianDays)}, and 90% within ${formatDays(delivery.p90Days)}.`}
        empty={delivery.months.length === 0 && 'Too few delivery dates in these dates to show a typical time.'}
        table={{ columns: ['Month', 'Orders', 'Typical'], rows: [...delivery.months].reverse().map((m) => [formatMonth(m.month), m.orders, formatDays(m.medianDays)]) }}
      >
        <ResponsiveContainer width="100%" height={268}>
          <BarChart data={delivery.months} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {monthAxis}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={36} unit="d" />
            <Tooltip cursor={CHART_CURSOR} content={<ChartTip<DeliveryMonth> title={(m) => formatMonth(m.month)} rows={(m) => [{ label: 'Typical', value: formatDays(m.medianDays), color: CHART.count }, { label: 'Orders', value: String(m.orders) }]} />} />
            <Bar isAnimationActive={false} dataKey="medianDays" fill={CHART.count} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  )
}
