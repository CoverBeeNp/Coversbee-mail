'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { paymentLeaderboard } from '@/lib/analytics/paymentLeaderboard'
import { categoryTotals, groupByMonth, matchesSpend, spendByMonth, type Spend, type SpendMonth } from '@/lib/expenses/spending'
import { BUSINESS_PAYER, isBusinessPayer } from '@/lib/statements/paidBy'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { toCsv } from '@/lib/csv'
import { formatAmount, formatCount, formatMonth, formatMonthLong, formatPercent, formatPeriod, formatRupees, formatShort, formatUsd } from '@/lib/format'
import { BarList, CHART_CURSOR, ChartCard, ChartLegend, ChartTip, Choice } from '../../charts/parts'
import { StatTile } from '../../StatTile'
import { ExportCsvButton } from '../ExportCsvButton'
import { DeleteExpenseButton } from './DeleteExpenseButton'
import { BillLink, BillWindow } from './BillPreview'

type Period = '6' | '12' | 'all'
const PERIODS: { key: Period; label: string }[] = [
  { key: '6', label: '6 months' },
  { key: '12', label: '12 months' },
  { key: 'all', label: 'All time' },
]
const ENTRIES_SHOWN = 20

const rupees = (value: number) => formatRupees(Math.round(value))
const sum = (rows: Spend[]) => rows.reduce((total, row) => total + row.amount, 0)

function monthsBack(month: string, count: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 - count, 1)).toISOString().slice(0, 7)
}

// When the money went, what on and who paid. Picking a bar narrows everything
// below it, and marks that part in the months.
export function ExpensesBoard({ rows, thisMonth }: { rows: Spend[]; thisMonth: string }) {
  const [period, setPeriod] = useState<Period>('12')
  const [category, setCategory] = useState<string | null>(null)
  const [paidBy, setPaidBy] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [showAll, setShowAll] = useState(false)

  const { from, to } = useMemo(() => {
    const days = rows.map((row) => row.date.slice(0, 7)).sort()
    const last = days.at(-1)! > thisMonth ? days.at(-1)! : thisMonth
    const first = days[0]
    const start = period === 'all' ? first : monthsBack(thisMonth, Number(period) - 1)
    return { from: start > first ? start : first, to: last }
  }, [rows, period, thisMonth])

  const inPeriod = useMemo(() => rows.filter((row) => row.date.slice(0, 7) >= from), [rows, from])
  const listed = inPeriod.filter((row) => matchesSpend(row, { category, paidBy, text }))
  const months = spendByMonth(inPeriod, listed, from, to)
  const filtered = category !== null || paidBy !== null || text.trim() !== ''

  const spent = sum(inPeriod)
  const byBusiness = sum(inPeriod.filter((row) => isBusinessPayer(row.paidBy)))
  const highest = months.reduce((most, row) => (row.picked > most.picked ? row : most), months[0])
  const biggest = categoryTotals(listed.filter((row) => row.date.startsWith(highest.month)))[0]
  // Each list ignores its own pick, so the other choices stay in view.
  const categories = categoryTotals(inPeriod.filter((row) => matchesSpend(row, { category: null, paidBy, text })))
  const payers = paymentLeaderboard(inPeriod.filter((row) => matchesSpend(row, { category, paidBy: null, text })))
  const payersTotal = payers.reduce((total, row) => total + row.total, 0)

  const groups = groupByMonth(listed)
  const shown: typeof groups = []
  for (const group of groups) {
    if (!showAll && shown.reduce((count, g) => count + g.rows.length, 0) >= ENTRIES_SHOWN) break
    shown.push(group)
  }
  const pickedName = [category, paidBy && `paid by ${paidBy}`, text.trim() && `"${text.trim()}"`].filter(Boolean).join(', ')
  const csv = toCsv(
    ['Date', 'Payment to', 'Payment by', 'Category', 'Amount (Rs)', 'Amount ($)', 'Description', 'Pay back', 'Bills'],
    listed.map((row) => [row.date, row.paidTo ?? '', row.paidBy ?? '', row.category, row.amount, row.amountUsd ?? '', row.note ?? '', row.payBack ?? '', row.bills.length])
  )

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choice label="Period" options={PERIODS} value={period} onChange={setPeriod} />
        {filtered && <button type="button" className="text-link text-sm" onClick={() => { setCategory(null); setPaidBy(null); setText('') }}>Clear filters</button>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Spent" value={rupees(spent)} note={`${formatMonth(from)} to ${formatMonth(to)}`} />
        <StatTile label="Average a month" value={rupees(spent / months.length)} note={`Over ${months.length} ${months.length === 1 ? 'month' : 'months'}`} />
        <StatTile label={`Paid by ${BUSINESS_PAYER}`} value={rupees(byBusiness)} note={spent > 0 ? `${formatPercent((byBusiness / spent) * 100)} of it` : null} />
        <StatTile label="Paid by others" value={rupees(spent - byBusiness)} note="Never left the bank, unless paid back" />
      </div>

      <ChartCard
        title={filtered ? `Spent each month: ${pickedName}` : 'Spent each month'}
        takeaway={highest.picked > 0 && biggest && `${formatMonthLong(highest.month)} was the highest at ${rupees(highest.picked)}${category ? '' : `, with ${rupees(biggest.total)} on ${biggest.name}`}.`}
        empty={highest.picked === 0 && 'No expense fits these filters.'}
        table={{
          columns: filtered ? ['Month', 'Picked (Rs)', 'All expenses (Rs)'] : ['Month', 'Spent (Rs)'],
          rows: [...months].reverse().map((row) => (filtered ? [formatMonth(row.month), formatAmount(row.picked), formatAmount(row.total)] : [formatMonth(row.month), formatAmount(row.total)])),
        }}
      >
        {filtered && <ChartLegend series={[{ label: 'Picked', color: CHART.expenses }, { label: 'Everything else', color: CHART.countLight }]} />}
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={months} margin={{ left: 0, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="month" tickFormatter={formatMonth} minTickGap={12} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={formatShort} width={48} />
            <Tooltip cursor={CHART_CURSOR} content={<ChartTip<SpendMonth> title={(row) => formatMonthLong(row.month)} rows={(row) => (filtered
              ? [{ label: 'Picked', value: rupees(row.picked), color: CHART.expenses }, { label: 'All expenses', value: rupees(row.total) }]
              : [{ label: 'Spent', value: rupees(row.total), color: CHART.expenses }])} />} />
            <Bar isAnimationActive={false} dataKey="picked" stackId="spent" fill={CHART.expenses} stroke={CHART.surface} strokeWidth={filtered ? 1 : 0} radius={filtered ? 0 : BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />
            {filtered && <Bar isAnimationActive={false} dataKey="rest" stackId="spent" fill={CHART.countLight} stroke={CHART.surface} strokeWidth={1} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} />}
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ChartCard title="What it went on" takeaway="In rupees. Pick one to see only its entries.">
          <BarList
            color={CHART.expenses}
            selected={category}
            onSelect={(name) => setCategory(name === category ? null : name)}
            rows={categories.map((c) => ({ label: c.name, value: c.total, display: formatAmount(Math.round(c.total)), detail: `${formatCount(c.count)} ${c.count === 1 ? 'entry' : 'entries'}` }))}
          />
        </ChartCard>
        <ChartCard title="Who paid" takeaway="In rupees. Pick one to see only what they paid.">
          <BarList
            color={CHART.countMid}
            selected={payers.find((p) => p.paidBy === paidBy) ? paidBy : null}
            onSelect={(name) => setPaidBy(name === paidBy ? null : name)}
            rows={payers.map((p) => ({ label: p.paidBy, value: p.total, display: formatAmount(Math.round(p.total)), detail: payersTotal > 0 ? formatPercent((p.total / payersTotal) * 100) : undefined }))}
          />
        </ChartCard>
      </div>

      <section className="table-shell">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h2 className="font-semibold text-ink">{filtered ? `Entries: ${pickedName}` : 'Every entry'}</h2>
            <p className="text-sm text-muted">{formatCount(listed.length)} {listed.length === 1 ? 'entry' : 'entries'}, {rupees(sum(listed))}</p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-3 max-sm:w-full">
            <input type="search" aria-label="Search expenses" placeholder="Search who or what for" className="field-input sm:w-60" value={text} onChange={(e) => setText(e.target.value)} />
            <ExportCsvButton filename="expenses.csv" csv={csv} />
          </div>
        </div>
        {listed.length === 0 ? (
          <p className="border-t border-line px-4 py-8 text-center text-sm text-muted">No expense fits these filters.</p>
        ) : (
          <table>
            <thead className="max-md:sr-only">
              <tr>
                <th className="border-t">Date</th>
                <th className="border-t">Paid to</th>
                <th className="border-t">Category</th>
                <th className="border-t">Paid by</th>
                <th className="num border-t">Amount (Rs)</th>
                <th className="border-t"><span className="sr-only">Edit or delete</span></th>
              </tr>
            </thead>
            {shown.map((group) => (
              <tbody key={group.month}>
                <tr className="bg-paper">
                  <th scope="colgroup" className="border-t font-semibold! text-ink! md:hidden">{formatMonthLong(group.month)}</th>
                  <th scope="colgroup" colSpan={4} className="border-t font-semibold! text-ink! max-md:hidden">{formatMonthLong(group.month)}</th>
                  <td className="num whitespace-nowrap border-t font-semibold text-ink">{formatAmount(Math.round(group.total))}</td>
                  <td className="border-t max-md:hidden" />
                </tr>
                {group.rows.map((row) => <EntryRow key={row.id} row={row} />)}
              </tbody>
            ))}
          </table>
        )}
        {shown.length < groups.length || showAll ? (
          <div className="border-t border-line px-4 py-3">
            <button type="button" className="text-link text-sm" onClick={() => setShowAll((on) => !on)}>
              {showAll ? 'Show fewer' : `Show all ${formatCount(listed.length)} entries`}
            </button>
          </div>
        ) : null}
      </section>
    </>
  )
}

function EntryRow({ row }: { row: Spend }) {
  const [opened, setOpened] = useState<number | null>(null)
  const payBack = row.payBack && <span className={row.payBack.startsWith('To pay back') ? 'badge-gold mt-1' : 'mt-0.5 block text-xs text-muted'}>{row.payBack}</span>
  const bills = row.bills.length > 0 && (
    <span className="my-1.5 flex flex-wrap gap-2 md:mb-0">
      {row.bills.map((bill, i) => <BillLink key={bill.id} bill={bill} className="inline-flex items-center rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-gold-text transition-colors hover:border-gold-dark md:px-2 md:py-0.5" onOpen={() => setOpened(i)}>{row.bills.length > 1 ? `Bill ${i + 1}` : 'Bill'}</BillLink>)}
    </span>
  )
  const actions = (
    <span className="flex gap-4 whitespace-nowrap md:justify-end">
      <Link href={`/finance/expenses/${row.id}/edit`} className="text-link" aria-label={`Edit ${row.paidTo ?? 'expense'}, ${formatPeriod(row.date)}`}>Edit</Link>
      <DeleteExpenseButton id={row.id} />
    </span>
  )
  return (
    <tr>
      <td className="whitespace-nowrap text-ink-soft max-md:hidden">{formatPeriod(row.date)}</td>
      <td className="[overflow-wrap:anywhere] max-md:w-full">
        <span className="font-medium text-ink">{row.paidTo || row.category}</span>
        {row.note && <span className="block text-xs text-muted">{row.note}</span>}
        {bills}
        {opened !== null && <BillWindow bills={row.bills} start={opened} owner={{ who: row.paidTo || row.category, date: row.date, amount: row.amount }} onClose={() => setOpened(null)} />}
        <span className="mt-0.5 block text-xs text-muted md:hidden">{formatPeriod(row.date)}, {row.category}{row.paidBy && `, by ${row.paidBy}`}</span>
        <span className="block md:hidden">{payBack}</span>
        <span className="mt-1.5 block md:hidden">{actions}</span>
      </td>
      <td className="text-ink-soft max-md:hidden">{row.category}</td>
      <td className="text-ink-soft max-md:hidden">{row.paidBy}{payBack && <span className="block">{payBack}</span>}</td>
      <td className="num whitespace-nowrap font-semibold text-ink max-md:align-top">
        {formatAmount(row.amount)}
        {row.amountUsd != null && <span className="block text-xs font-normal text-muted">{formatUsd(row.amountUsd)}</span>}
      </td>
      <td className="max-md:hidden">{actions}</td>
    </tr>
  )
}
