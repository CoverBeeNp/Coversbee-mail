import type { Metadata } from 'next'
import Link from 'next/link'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { getDailyMetrics } from '@/lib/reports/cachedReports'
import { monthlyFromDaily, monthToDate } from '@/lib/metrics/dailyMetrics'
import { nepalToday } from '@/lib/nepalTime'
import { listStatements } from '@/lib/statements/statements'
import { listClosedMonths } from '@/lib/closing/closeMonth'
import { MATCH_WITHIN, monthLedger } from '@/lib/statements/ledger'
import { listRepayments } from '@/lib/expenses/repayments'
import { BUSINESS_PAYER, bankTiming, type PaidExpense } from '@/lib/statements/paidBy'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { previousMonthKey } from '@/lib/statements/monthKey'
import { formatMonthLong, formatRupees } from '@/lib/format'
import { PageNotes } from '../../PageNotes'
import { BankCheck } from './BankCheck'
import { BalanceCharts } from './BalanceCharts'
import { MonthLedgerTable } from './MonthLedgerTable'

export const metadata: Metadata = { title: 'Statements' }

export const dynamic = 'force-dynamic'

function currentTime(): Date {
  return new Date()
}

export default async function StatementsPage() {
  await requireUser()
  const now = currentTime()
  const service = createServiceClient()
  const [statements, dailyRows, bank, expenses, repayments, closed] = await Promise.all([
    listStatements(),
    getDailyMetrics(),
    service.from('bank_balance').select('amount, updated_at').eq('id', true).single(),
    fetchAllRows<PaidExpense>(service, 'expenses', 'id, amount, expense_date, paid_by', 'expense_date'),
    listRepayments(),
    listClosedMonths(),
  ])
  if (bank.error) throw new Error(`Failed to load the bank balance: ${bank.error.message}`)

  const thisMonth = nepalToday(now).slice(0, 7)
  const timing = bankTiming(expenses, repayments)
  const rows = monthLedger(monthlyFromDaily(dailyRows), statements, previousMonthKey(thisMonth), timing)
  // Last month until it has a balance, then the current one as a preview.
  const lastMonth = previousMonthKey(thisMonth)
  const toClose = statements.some((s) => s.month === lastMonth) ? thisMonth : lastMonth
  const soFar = monthToDate(dailyRows, now)
  const latest = rows.findLast((row) => row.endBalance !== null)

  return (
    <div className="page space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-bold text-ink">Statements</h1>
            <PageNotes
              notes={[
                `Our data is revenue less the expenses ${BUSINESS_PAYER} paid that month, using what is entered now. Expenses with anyone else under Payment by are left out, until the day they are paid back, because the money hadn't left the bank. They still count in profit on their own date.`,
                'Type in the balance as it was on the last day of the month. A balance from a few days earlier puts those days in the wrong month. If the bank holds less than our data says, a missing expense is the usual cause.',
                `A month matches when the bank and our data are within ${formatRupees(MATCH_WITHIN)}.`,
                <>Other reasons for a gap: cash the courier hasn&apos;t paid over yet, delivery charges, loan payments, or the owner putting money in or taking it out.</>,
                'Closing a month saves its costs to Expenses and its report as it was that day. For ads it uses what Meta recorded, at the rate you give, unless ads are already in Expenses for the month.',
                "Saving a month's balance also locks its statement, which keeps the figures as they were that day. Correcting the balance later changes only the balance.",
                'Months follow Nepal time, as on the Data page.',
              ]}
            />
          </div>
          <p className="mt-1 max-w-prose text-sm text-muted">Close each month to record its last costs and bank balance, check them against each other, and get its report.</p>
        </div>
        <Link href={`/finance/statements/${toClose}/close`} className="btn-gold">{toClose === thisMonth ? `Preview the ${formatMonthLong(toClose)} report` : `Close ${formatMonthLong(toClose)}`}</Link>
      </div>

      {latest && latest.endBalance !== null ? (
        <section className="card">
          <h2 className="mb-4 font-semibold text-ink">{formatMonthLong(latest.month)}: does the bank agree?</h2>
          <BankCheck start={latest.change === null ? null : latest.endBalance - latest.change} sales={latest.revenue} paid={latest.expenses} closing={latest.endBalance} />
          {latest.change === null && <p className="mt-4 text-sm text-muted">Add the balance at the end of {formatMonthLong(previousMonthKey(latest.month))} to check this month.</p>}
          {timing.owed.length > 0 && (
            <p className="mt-4 border-t border-line pt-4 text-sm text-ink-soft">
              {BUSINESS_PAYER} still has to pay back {timing.owed.map((o) => `${o.name} ${formatRupees(o.amount)}`).join(', ')}. That money is in the balance until then. <Link href="/finance/expenses" className="text-link">See what for</Link>
            </p>
          )}
        </section>
      ) : (
        <p className="card text-sm text-ink-soft">Start with the last two months. The check shows once a month and the one before it both have a balance.</p>
      )}

      <BalanceCharts rows={rows} />
      <MonthLedgerTable rows={rows} closed={closed} toClose={toClose} current={{ month: thisMonth, balance: Number(bank.data.amount), updatedAt: bank.data.updated_at, dataLeft: soFar.profit + (timing.byOthers.get(thisMonth) ?? 0) - (timing.paidBack.get(thisMonth) ?? 0) }} />
    </div>
  )
}
