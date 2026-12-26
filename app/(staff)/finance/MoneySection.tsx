'use client'

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { MonthlySummary } from '@/lib/analytics/monthly'
import type { ExpenseBreakdownRow } from '@/lib/analytics/expenseBreakdown'
import type { PaymentMix } from '@/lib/analytics/payments'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatAmount, formatMonth, formatPercent, formatPeriod, formatRupees, formatShort } from '@/lib/format'
import { BarList, CHART_CURSOR, ChartCard, ChartLegend, ChartTip } from '../charts/parts'

type MoneyMonth = MonthlySummary & { running: number }

const CATEGORIES_SHOWN = 8

function monthAxis(hide = false) {
  return <XAxis dataKey="month" hide={hide} tickFormatter={formatPeriod} minTickGap={16} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
}

const amountAxis = <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />

export function MoneySection({
  periods,
  byDay,
  breakdown,
  payments,
}: {
  // One entry a month, or a day when the picked dates are short.
  periods: MonthlySummary[]
  byDay: boolean
  breakdown: ExpenseBreakdownRow[]
  payments: PaymentMix
}) {
  const months = periods.reduce<MoneyMonth[]>((list, m) => [...list, { ...m, running: (list.at(-1)?.running ?? 0) + m.profit }], [])
  const last = months.at(-1)
  const ahead = months.filter((m) => m.profit > 0).length
  const lowest = months.reduce<MoneyMonth | undefined>((low, m) => (!low || m.running < low.running ? m : low), undefined)

  const spent = breakdown.reduce((sum, row) => sum + row.total, 0)
  const categories = [...breakdown].sort((a, b) => b.total - a.total)
  const tail = categories.slice(CATEGORIES_SHOWN)
  const shown = tail.length > 1
    ? [...categories.slice(0, CATEGORIES_SHOWN), { categoryName: `${tail.length} smaller categories`, total: tail.reduce((sum, row) => sum + row.total, 0) }]
    : categories

  const { cod, online } = payments.kinds

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <ChartCard
        className="lg:col-span-2"
        title={`Money in and out by ${byDay ? 'day' : 'month'}`}
        takeaway={!byDay && months.length > 1 && `Sales covered every expense in ${ahead} of ${months.length} months. Stock counts in the month it was paid for, so months with a big stock order dip.`}
        empty={months.length === 0 && 'No orders or expenses in these dates.'}
        table={{
          columns: [byDay ? 'Day' : 'Month', 'Revenue', 'Expenses', 'Profit', 'Added up'],
          rows: [...months].reverse().map((m) => [formatPeriod(m.month), formatAmount(m.revenue), formatAmount(m.expenses), formatAmount(m.profit), formatAmount(m.running)]),
        }}
      >
        <ChartLegend series={[{ label: 'Revenue', color: CHART.revenue }, { label: 'Expenses', color: CHART.expenses }]} />
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={months} syncId="money" barGap={2} margin={{ left: 0, right: 8, bottom: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {monthAxis(true)}
            {amountAxis}
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTip<MoneyMonth> title={(m) => formatPeriod(m.month)} rows={(m) => [
                { label: 'Revenue', value: formatRupees(m.revenue), color: CHART.revenue },
                { label: 'Expenses', value: formatRupees(m.expenses), color: CHART.expenses },
              ]} />}
            />
            <Bar isAnimationActive={false} dataKey="revenue" fill={CHART.revenue} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />
            <Bar isAnimationActive={false} dataKey="expenses" fill={CHART.expenses} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />
          </BarChart>
        </ResponsiveContainer>
        <p className="mb-1 mt-3 text-sm text-ink-soft">What was left each {byDay ? 'day' : 'month'}</p>
        <ResponsiveContainer width="100%" height={170}>
          <BarChart data={months} syncId="money" margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {monthAxis()}
            {amountAxis}
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTip<MoneyMonth> title={(m) => formatPeriod(m.month)} rows={(m) => [
                { label: m.profit < 0 ? 'Short by' : 'Left', value: formatRupees(Math.abs(m.profit)), color: m.profit < 0 ? CHART.loss : CHART.profit },
              ]} />}
            />
            <ReferenceLine y={0} stroke={CHART.axis} />
            <Bar isAnimationActive={false} dataKey="profit" radius={2} maxBarSize={MAX_BAR}>
              {months.map((m) => <Cell key={m.month} fill={m.profit < 0 ? CHART.loss : CHART.profit} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Where the money goes"
        takeaway={categories[0] && spent > 0 && `${categories[0].categoryName} is ${formatPercent((categories[0].total / spent) * 100)} of ${formatRupees(Math.round(spent))} spent.`}
        empty={categories.length === 0 && 'No expenses in these dates.'}
      >
        <BarList color={CHART.expenses} rows={shown.map((row) => ({ label: row.categoryName, value: row.total, display: formatAmount(Math.round(row.total)), detail: formatPercent((row.total / spent) * 100) }))} />
      </ChartCard>

      <ChartCard
        title="Revenue less expenses, added up"
        takeaway={last && lowest && (
          <>
            {last.running < 0 ? `${formatRupees(Math.round(-last.running))} more has gone out than come in over this time.` : `${formatRupees(Math.round(last.running))} more has come in than gone out over this time.`}
            {lowest.running < 0 && lowest.month !== last.month && ` The lowest point was ${formatRupees(Math.round(-lowest.running))} behind, ${byDay ? 'on' : 'in'} ${formatPeriod(lowest.month)}.`}
          </>
        )}
        empty={months.length < 2 && 'Pick more days to see them added up.'}
        table={{ columns: [byDay ? 'Day' : 'Month', 'Left', 'Added up'], rows: [...months].reverse().map((m) => [formatPeriod(m.month), formatAmount(m.profit), formatAmount(m.running)]) }}
      >
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={months} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {monthAxis()}
            {amountAxis}
            <Tooltip
              cursor={{ stroke: CHART.axis }}
              content={<ChartTip<MoneyMonth> title={(m) => `By the end of ${formatPeriod(m.month)}`} rows={(m) => [{ label: 'Added up', value: formatRupees(m.running), color: CHART.count }]} />}
            />
            <ReferenceLine y={0} stroke={CHART.axis} />
            <Area isAnimationActive={false} type="linear" dataKey="running" stroke={CHART.count} strokeWidth={2} fill={CHART.count} fillOpacity={0.1} activeDot={{ r: 5, stroke: CHART.surface, strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="How customers pay"
        takeaway={cod.orders > 0 && online.orders > 0 && `${formatPercent(cod.lostPercent)} of cash on delivery orders were cancelled or returned, against ${formatPercent(online.lostPercent)} of orders paid online.`}
        empty={payments.orders === 0 && 'No payment methods recorded in these dates.'}
        table={{ columns: ['Month', 'Cash on delivery', 'Paid online', 'Other'], rows: [...payments.months].reverse().map((m) => [formatMonth(m.month), m.cod, m.online, m.other]) }}
      >
        <ChartLegend series={[{ label: 'Cash on delivery', color: CHART.count }, { label: 'Paid online', color: CHART.countMid }, { label: 'Other', color: CHART.countLight }]} />
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={payments.months} margin={{ left: 0, right: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            {monthAxis()}
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} allowDecimals={false} width={36} />
            <Tooltip
              cursor={CHART_CURSOR}
              content={<ChartTip<PaymentMix['months'][number]> title={(m) => formatMonth(m.month)} rows={(m) => [
                { label: 'Cash on delivery', value: String(m.cod), color: CHART.count },
                { label: 'Paid online', value: String(m.online), color: CHART.countMid },
                { label: 'Other', value: String(m.other), color: CHART.countLight },
              ]} />}
            />
            <Bar isAnimationActive={false} dataKey="cod" stackId="pay" fill={CHART.count} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
            <Bar isAnimationActive={false} dataKey="online" stackId="pay" fill={CHART.countMid} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
            <Bar isAnimationActive={false} dataKey="other" stackId="pay" fill={CHART.countLight} stroke={CHART.surface} strokeWidth={1} maxBarSize={MAX_BAR} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  )
}
