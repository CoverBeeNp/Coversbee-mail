'use client'

import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { LedgerMonth } from '@/lib/statements/ledger'
import { AXIS_TICK, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatAmount, formatMonth, formatMonthLong, formatRupees, formatShort } from '@/lib/format'
import { CHART_CURSOR, ChartCard, ChartLegend, ChartTip } from '../../charts/parts'

const BANK = { label: 'Change in the bank', color: CHART.count }
const DATA = { label: 'Our data', color: CHART.profit }

export function BalanceCharts({ rows }: { rows: LedgerMonth[] }) {
  const entered = rows.filter((row) => row.endBalance !== null)
  if (entered.length < 2) return null
  // Months not entered between the first and last stay in, as gaps in the line.
  const line = rows.slice(rows.indexOf(entered[0]), rows.indexOf(entered.at(-1)!) + 1)
  const compared = rows.filter((row) => row.change !== null)
  const matching = compared.filter((row) => row.matches).length
  const widest = compared.reduce<LedgerMonth | null>((most, row) => (!most || Math.abs(row.difference!) > Math.abs(most.difference!) ? row : most), null)
  const axes = (
    <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={16} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
  )

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard
        title="Bank balance at each month end"
        table={{ columns: ['Month', 'Balance (Rs)'], rows: [...entered].reverse().map((row) => [formatMonth(row.month), formatAmount(row.endBalance!)]) }}
      >
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={line} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {axes}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />
            <Tooltip cursor={{ stroke: CHART.axis }} content={<ChartTip<LedgerMonth> title={(row) => `End of ${formatMonthLong(row.month)}`} rows={(row) => [{ label: 'Balance', value: row.endBalance === null ? 'Not entered' : formatRupees(row.endBalance), color: CHART.count }]} />} />
            <Line isAnimationActive={false} type="linear" dataKey="endBalance" stroke={CHART.count} strokeWidth={2} dot={{ r: 3, fill: CHART.count, strokeWidth: 0 }} activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Does the bank agree with our data?"
        takeaway={widest && (matching === compared.length
          ? `Every month compared matches.`
          : `${matching} of ${compared.length} months match. ${formatMonthLong(widest.month)} is furthest out, by ${formatRupees(Math.round(Math.abs(widest.difference!)))}.`)}
        empty={compared.length === 0 && 'Enter two months in a row to compare them.'}
        table={{
          columns: ['Month', `${BANK.label} (Rs)`, `${DATA.label} (Rs)`, 'Gap (Rs)'],
          rows: [...compared].reverse().map((row) => [formatMonth(row.month), formatAmount(row.change!), formatAmount(row.dataLeft), formatAmount(row.difference!)]),
        }}
      >
        <ChartLegend series={[BANK, DATA]} />
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={compared} barGap={2} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {axes}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTip<LedgerMonth> title={(row) => formatMonthLong(row.month)} rows={(row) => [
                { ...BANK, value: formatRupees(row.change!) },
                { ...DATA, value: formatRupees(row.dataLeft) },
                { label: 'Gap', value: formatRupees(row.difference!) },
              ]} />}
            />
            <ReferenceLine y={0} stroke={CHART.axis} />
            <Bar isAnimationActive={false} dataKey="change" fill={BANK.color} radius={2} maxBarSize={MAX_BAR} />
            <Bar isAnimationActive={false} dataKey="dataLeft" fill={DATA.color} radius={2} maxBarSize={MAX_BAR} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  )
}
