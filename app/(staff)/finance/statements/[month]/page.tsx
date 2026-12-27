import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getStatement } from '@/lib/statements/statements'
import { getMonthReport } from '@/lib/closing/closeMonth'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { loadTiming } from '@/lib/statements/loadTiming'
import { sumOwed } from '@/lib/statements/paidBy'
import { previousMonthKey } from '@/lib/statements/monthKey'
import { MonthReportView } from '../MonthReportView'
import { DeleteStatementButton } from './DeleteStatementButton'
import { NotesSection } from './NotesSection'
import { PrintButton } from './PrintButton'
import { formatCount, formatDate, formatMonthLong, formatPercent, formatRupees } from '@/lib/format'
import { toCsv } from '@/lib/csv'
import { ExportCsvButton } from '../../ExportCsvButton'
import { Figures, NumberTable, ReportSection, ReportSheet, type NumberRow } from '../ReportSheet'

const rupees = (value: number) => formatRupees(Math.round(value))

function deltaLabel(current: number, previous: number | null): string | null {
  if (previous === null) return null
  if (previous === 0) return null
  const percent = ((current - previous) / Math.abs(previous)) * 100
  const sign = percent >= 0 ? '+' : ''
  return `${sign}${formatPercent(percent)} vs prior month`
}

export async function generateMetadata({ params }: { params: Promise<{ month: string }> }): Promise<Metadata> {
  const { month } = await params
  return { title: /^\d{4}-\d{2}/.test(month) ? `${formatMonthLong(month)} statement` : 'Statement' }
}

export default async function StatementDetailPage({ params }: { params: Promise<{ month: string }> }) {
  await requireUser()
  const { month } = await params
  const [statement, closed, timing] = await Promise.all([getStatement(month), getMonthReport(month), loadTiming(createServiceClient())])
  if (!statement) notFound()
  const notes = statement.notes ?? closed?.report.notes ?? ''

  // Less ads still to be paid back at the time, as on Statements.
  const adsOwed = sumOwed(timing.adsOwedAt(month))
  const opening = statement.openingBalance === null ? null : statement.openingBalance - sumOwed(timing.adsOwedAt(previousMonthKey(month)))
  const closing = statement.closingBalance - adsOwed

  const revenueDelta = deltaLabel(statement.revenue, statement.prevMonthRevenue)
  const profitDelta = deltaLabel(statement.profit, statement.prevMonthProfit)

  const change = opening === null ? null : closing - opening

  const csv = toCsv(
    ['Section', 'Name', 'Value'],
    [
      ['Summary', 'Revenue', statement.revenue],
      ['Summary', 'Expenses', statement.expenses],
      ['Summary', 'Profit', statement.profit],
      ['Summary', 'Margin %', statement.marginPercent],
      ['Summary', 'Opening balance', opening ?? ''],
      ['Summary', 'Closing balance', closing],
      ['Summary', 'Change in balance', change ?? ''],
      ...statement.categoryBreakdown.map((row) => ['Expense category', row.categoryName, row.total]),
      ...statement.topProducts.map((row) => ['Top product', row.name, row.revenue]),
      ...statement.topColors.map((row) => ['Top color', row.color, row.revenue]),
      ...statement.topDeviceModels.map((row) => ['Top device model', row.model, row.unitsSold]),
    ] as (string | number)[][]
  )

  const ofExpenses = (value: number) => (statement.expenses > 0 ? formatPercent((value / statement.expenses) * 100) : '—')
  const note = `${closed ? `Closed ${formatDate(closed.closedAt)}` : `Generated ${formatDate(statement.generatedAt)}`}. The figures are locked as they were that day.`

  return (
    <div className="page-narrow space-y-4 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/finance/statements" className="text-link text-sm">Back to Statements</Link>
        <div className="flex flex-wrap gap-2">
          <DeleteStatementButton month={statement.month} />
          <ExportCsvButton filename={`statement-${statement.month}.csv`} csv={csv} />
          <PrintButton />
        </div>
      </div>

      <ReportSheet kind={closed ? 'Monthly business financial report' : 'Monthly financial statement'} title={formatMonthLong(statement.month)} note={note}>
        {closed ? <MonthReportView report={{ ...closed.report, notes: '' }} /> : (
          <div className="space-y-10">
            <Figures
              figures={[
                { label: 'Sales', value: rupees(statement.revenue), note: revenueDelta },
                { label: 'Expenses', value: rupees(statement.expenses) },
                { label: statement.profit < 0 ? 'Loss' : 'Profit', value: rupees(Math.abs(statement.profit)), tone: statement.profit < 0 ? 'text-negative' : 'text-positive', note: profitDelta },
                { label: 'Kept from sales', value: statement.profit > 0 ? formatPercent(statement.marginPercent) : '—' },
              ]}
            />

            <ReportSection title="Bank balance">
              <Figures
                figures={[
                  { label: 'Start of month', value: opening === null ? 'Not entered' : rupees(opening) },
                  { label: 'End of month', value: rupees(closing), note: adsOwed > 0 ? `After ${rupees(adsOwed)} of ads owed` : null },
                  { label: 'Change', value: change === null ? '—' : rupees(change) },
                ]}
              />
              <p className="mt-3 text-sm text-muted print:hidden">
                {change === null ? 'Enter the balance for the month before to see the change.' : 'The Statements page compares this change with sales and expenses.'}
              </p>
            </ReportSection>

            <ReportSection title="What the money went on">
              {statement.categoryBreakdown.length === 0
                ? <p className="text-sm text-muted">No expenses recorded this month.</p>
                : (
                  <NumberTable
                    columns={['Category', 'Amount', 'Of expenses']}
                    rows={[
                      ...statement.categoryBreakdown.map((row) => ({ label: row.categoryName, values: [rupees(row.total), ofExpenses(row.total)] })),
                      { label: 'Total', values: [rupees(statement.expenses), ofExpenses(statement.expenses)], strong: true },
                    ]}
                  />
                )}
            </ReportSection>

            <div className="grid grid-cols-1 gap-10 md:grid-cols-3 print:grid-cols-3">
              <TopList title="Best designs" columns={['Design', 'Sales']} rows={statement.topProducts.map((row) => ({ label: row.name, values: [rupees(row.revenue)] }))} />
              <TopList title="Best colours" columns={['Colour', 'Sales']} rows={statement.topColors.map((row) => ({ label: row.color, values: [rupees(row.revenue)] }))} />
              <TopList title="Best phones" columns={['Phone', 'Items']} rows={statement.topDeviceModels.map((row) => ({ label: row.model, values: [formatCount(row.unitsSold)] }))} />
            </div>
          </div>
        )}
        <NotesSection month={statement.month} notes={notes} />
      </ReportSheet>
    </div>
  )
}

function TopList({ title, columns, rows }: { title: string; columns: string[]; rows: NumberRow[] }) {
  return (
    <ReportSection title={title}>
      {rows.length === 0 ? <p className="text-sm text-muted">No sales this month.</p> : <NumberTable columns={columns} rows={rows} />}
    </ReportSection>
  )
}
