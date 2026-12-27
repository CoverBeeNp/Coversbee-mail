'use client'

import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { LedgerMonth } from '@/lib/statements/ledger'
import { BUSINESS_PAYER } from '@/lib/statements/paidBy'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART } from '@/lib/chartTheme'
import { formatAmount, formatMonth, formatMonthLong, formatRupees, formatShort } from '@/lib/format'
import { CHART_CURSOR, ChartCard, ChartLegend, ChartTip } from '../../charts/parts'

const IN = { label: 'Sales', color: CHART.revenue }
const OUT = { label: `Costs ${BUSINESS_PAYER} paid`, color: CHART.expenses }
const MONTHS_WITHOUT_BALANCES = 6
// A set width keeps each month's two bars side by side.
const BAR = 14

const rupees = (value: number) => formatRupees(Math.round(value))

// The balance, and beside it the money in and out that moved it, over the
// same months.
export function BalanceCharts({ rows }: { rows: LedgerMonth[] }) {
  const entered = rows.filter((row) => row.endBalance !== null)
  const months = entered.length > 0 ? rows.slice(rows.indexOf(entered[0])) : rows.slice(-MONTHS_WITHOUT_BALANCES)
  if (months.length === 0) return null
  // Months not entered between the first and last stay in, as gaps in the line.
  const line = entered.length > 1 ? rows.slice(rows.indexOf(entered[0]), rows.indexOf(entered.at(-1)!) + 1) : []
  const [low, high] = [...entered].sort((a, b) => a.endBalance! - b.endBalance!).filter((_, i, all) => i === 0 || i === all.length - 1)
  const short = months.filter((row) => row.dataLeft < 0)
  const axes = (
    <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={12} padding={{ left: 12, right: 12 }} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
  )

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard
        title="Balance at each month end"
        takeaway={line.length > 1 && high && `Highest at the end of ${formatMonthLong(high.month)}, lowest at the end of ${formatMonthLong(low.month)}.`}
        empty={line.length < 2 && 'Shows once two months have a balance.'}
        table={{ columns: ['Month', 'Balance (Rs)'], rows: [...entered].reverse().map((row) => [formatMonth(row.month), formatAmount(row.endBalance!)]) }}
      >
        <div className="mt-auto">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={line} margin={{ left: 0, right: 24, top: 24 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              {axes}
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />
              <Tooltip cursor={{ stroke: CHART.axis }} content={<ChartTip<LedgerMonth> title={(row) => `End of ${formatMonthLong(row.month)}`} rows={(row) => [{ label: 'Balance', value: row.endBalance === null ? 'Not entered' : rupees(row.endBalance), color: CHART.count }]} />} />
              <Line isAnimationActive={false} type="linear" dataKey="endBalance" stroke={CHART.count} strokeWidth={2} dot={{ r: 4, fill: CHART.count, stroke: CHART.surface, strokeWidth: 2 }} activeDot={{ r: 6, stroke: CHART.surface, strokeWidth: 2 }}>
                <LabelList
                  dataKey="endBalance"
                  content={({ x, y, value, index }) => (index === line.length - 1 && value != null ? <text x={Number(x)} y={Number(y) - 12} textAnchor="middle" fontSize={12} fontWeight={600} fill={CHART.count}>{formatShort(Number(value))}</text> : null)}
                />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard
        title="What moved it"
        takeaway={short.length === 0 ? 'Sales covered the costs in every month.' : `More was paid out than came in during ${short.length} of ${months.length} months.`}
        table={{
          columns: ['Month', `${IN.label} (Rs)`, `${OUT.label} (Rs)`, 'Left (Rs)'],
          rows: [...months].reverse().map((row) => [formatMonth(row.month), formatAmount(row.revenue), formatAmount(row.expenses), formatAmount(row.dataLeft)]),
        }}
      >
        <div className="mt-auto">
          <ChartLegend series={[IN, OUT]} />
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={months} barGap={2} margin={{ left: 0, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              {axes}
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />
              <Tooltip
                cursor={CHART_CURSOR}
                content={<ChartTip<LedgerMonth> title={(row) => formatMonthLong(row.month)} rows={(row) => [
                  { ...IN, value: rupees(row.revenue) },
                  { ...OUT, value: rupees(row.expenses) },
                  { label: 'Left', value: rupees(row.dataLeft) },
                ]} />}
              />
              <Bar isAnimationActive={false} dataKey="revenue" fill={IN.color} radius={BAR_RADIUS_TOP} barSize={BAR} />
              <Bar isAnimationActive={false} dataKey="expenses" fill={OUT.color} radius={BAR_RADIUS_TOP} barSize={BAR} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  )
}
