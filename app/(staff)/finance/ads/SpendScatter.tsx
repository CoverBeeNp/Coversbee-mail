'use client'

import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { AXIS_TICK, CHART } from '@/lib/chartTheme'
import { formatCount, formatPeriod, formatRupees, formatShort, formatUsd } from '@/lib/format'
import { ChartTip } from '../../charts/parts'

export type ScatterPoint = { start: string; adSpend: number; revenue: number; orders: number }

// One dot per full week. Dots rising to the right mean bigger-spend weeks
// were bigger-sales weeks too.
export function SpendScatter({ points }: { points: ScatterPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ScatterChart margin={{ left: 0, right: 16, top: 8, bottom: 8 }}>
        <CartesianGrid stroke={CHART.grid} />
        <XAxis
          type="number"
          dataKey="adSpend"
          name="Ad spend"
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={{ stroke: CHART.grid }}
          tickFormatter={(v: number) => `$${v}`}
          label={{ value: 'Ad spend in the week (USD)', position: 'insideBottom', offset: -4, fill: CHART.axis, fontSize: 12 }}
          height={44}
        />
        <YAxis
          type="number"
          dataKey="revenue"
          name="Sales"
          tick={AXIS_TICK}
          tickLine={false}
          axisLine={false}
          width={48}
          tickFormatter={formatShort}
        />
        <Tooltip content={<ChartTip<ScatterPoint> title={(p) => `Week of ${formatPeriod(p.start)}`} rows={(p) => [
            { label: 'Ad spend', value: formatUsd(p.adSpend) },
            { label: 'Sales', value: formatRupees(p.revenue) },
            { label: 'Orders', value: formatCount(p.orders) },
          ]} />} cursor={{ strokeDasharray: '3 3', stroke: CHART.axis }} />
        <Scatter isAnimationActive={false} data={points} fill={CHART.ads} fillOpacity={0.75} stroke={CHART.surface} strokeWidth={2} />
      </ScatterChart>
    </ResponsiveContainer>
  )
}
