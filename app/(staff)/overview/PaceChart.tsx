'use client'

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { MonthPace, PaceDay } from '@/lib/analytics/periodCompare'
import { AXIS_TICK, CHART } from '@/lib/chartTheme'
import { formatRupees, formatShort } from '@/lib/format'
import { ChartLegend, ChartTip } from '../charts/parts'

// Sales so far this month against the same days of last month.
export function PaceChart({ pace }: { pace: MonthPace }) {
  const gap = pace.soFar - pace.lastByNow
  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">
        {pace.lastTotal === 0
          ? 'No sales last month to compare with.'
          : gap === 0
            ? 'Sales are level with this day last month.'
            : <>Sales are <span className="font-semibold text-ink">{formatRupees(Math.round(Math.abs(gap)))} {gap > 0 ? 'ahead of' : 'behind'}</span> this day last month.</>}
      </p>
      <ChartLegend series={[{ label: 'This month', color: CHART.revenue, line: true }, { label: 'Last month', color: CHART.countLight, line: true }]} />
      <ResponsiveContainer width="100%" height={170}>
        <LineChart data={pace.days} margin={{ left: 0, right: 8, top: 4 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis dataKey="day" ticks={[1, 10, 20, 30]} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={40} />
          <Tooltip
            cursor={{ stroke: CHART.axis }}
            content={<ChartTip<PaceDay> title={(d) => `By day ${d.day}`} rows={(d) => [
              ...(d.thisMonth === null ? [] : [{ label: 'This month', value: formatRupees(Math.round(d.thisMonth)), color: CHART.revenue }]),
              ...(d.lastMonth === null ? [] : [{ label: 'Last month', value: formatRupees(Math.round(d.lastMonth)), color: CHART.countLight }]),
            ]} />}
          />
          <Line isAnimationActive={false} type="linear" dataKey="lastMonth" stroke={CHART.countLight} strokeWidth={2} dot={false} />
          <Line isAnimationActive={false} type="linear" dataKey="thisMonth" stroke={CHART.revenue} strokeWidth={2} dot={(p: { index: number; cx?: number; cy?: number }) => p.index === pace.today - 1 ? <circle key="now" cx={p.cx} cy={p.cy} r={5} fill={CHART.revenue} stroke={CHART.surface} strokeWidth={2} /> : <g key={p.index} />} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
