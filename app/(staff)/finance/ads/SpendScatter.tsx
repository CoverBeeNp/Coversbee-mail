'use client'

import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { AXIS_TICK, CHART } from '@/lib/chartTheme'
import { formatAmount, formatCount, formatUsd } from '@/lib/format'

export type ScatterPoint = { start: string; adSpend: number; revenue: number; orders: number }

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload: ScatterPoint }[] }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  const week = new Date(`${point.start}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-ink">Week of {week}</p>
      <p className="text-ink-soft">Ad spend: <span className="tabular-nums">{formatUsd(point.adSpend)}</span></p>
      <p className="text-ink-soft">Sales: <span className="tabular-nums">{formatAmount(point.revenue)}</span></p>
      <p className="text-ink-soft">Orders: <span className="tabular-nums">{formatCount(point.orders)}</span></p>
    </div>
  )
}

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
          width={70}
          tickFormatter={(v: number) => v.toLocaleString()}
        />
        <Tooltip content={<PointTooltip />} cursor={{ strokeDasharray: '3 3', stroke: CHART.axis }} />
        <Scatter isAnimationActive={false} data={points} fill={CHART.ads} fillOpacity={0.75} stroke={CHART.surface} strokeWidth={2} />
      </ScatterChart>
    </ResponsiveContainer>
  )
}
