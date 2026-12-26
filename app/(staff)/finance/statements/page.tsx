import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { getDailyMetrics } from '@/lib/reports/cachedReports'
import { monthlyFromDaily, monthToDate, nepalToday } from '@/lib/metrics/dailyMetrics'
import { listStatements } from '@/lib/statements/statements'
import { MATCH_WITHIN, monthLedger } from '@/lib/statements/ledger'
import { previousMonthKey } from '@/lib/statements/monthKey'
import { formatMonthLong, formatRupees } from '@/lib/format'
import { PageNotes } from '../../PageNotes'
import { StatTile } from '../../StatTile'
import { BalanceCharts } from './BalanceCharts'
import { MonthLedgerTable } from './MonthLedgerTable'
import { gapText } from './gapText'

export const metadata: Metadata = { title: 'Statements' }

export const dynamic = 'force-dynamic'

function currentTime(): Date {
  return new Date()
}

export default async function StatementsPage() {
  await requireUser()
  const now = currentTime()
  const [statements, dailyRows, bank] = await Promise.all([
    listStatements(),
    getDailyMetrics(),
    createServiceClient().from('bank_balance').select('amount, updated_at').eq('id', true).single(),
  ])
  if (bank.error) throw new Error(`Failed to load the bank balance: ${bank.error.message}`)

  const thisMonth = nepalToday(now).slice(0, 7)
  const rows = monthLedger(monthlyFromDaily(dailyRows), statements, previousMonthKey(thisMonth))
  const soFar = monthToDate(dailyRows, now)
  const latest = rows.findLast((row) => row.endBalance !== null)

  return (
    <div className="page space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Statements</h1>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Type in the bank balance at the end of each month. You then see how much it changed, and whether that agrees with the sales and expenses recorded here.
        </p>
      </div>

      {latest && latest.endBalance !== null ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label={`Bank, end of ${formatMonthLong(latest.month)}`} value={formatRupees(latest.endBalance)} />
          <StatTile label="Change that month" value={latest.change === null ? '—' : formatRupees(latest.change)} note={latest.change === null ? `Needs the balance at the end of ${formatMonthLong(previousMonthKey(latest.month))}` : null} />
          <StatTile label="Our data says" value={formatRupees(latest.dataLeft)} note="Revenue less expenses" />
          <StatTile
            label="Gap"
            value={latest.difference === null ? '—' : latest.matches ? 'Matches' : formatRupees(Math.abs(latest.difference))}
            tone={latest.matches ? 'positive' : 'plain'}
            note={latest.difference === null ? null : latest.matches ? gapText(latest.difference) : `${latest.difference > 0 ? 'More' : 'Less'} in the bank than our data says`}
          />
        </div>
      ) : (
        <p className="card text-sm text-ink-soft">Start with the last two months. The change shows once a month and the one before it both have a balance.</p>
      )}

      <BalanceCharts rows={rows} />
      <MonthLedgerTable rows={rows} current={{ month: thisMonth, balance: Number(bank.data.amount), updatedAt: bank.data.updated_at, dataLeft: soFar.profit }} />

      <PageNotes
        notes={[
          'Our data is revenue less expenses for the month, using what is entered now. If the bank holds less than our data says, a missing expense is the usual cause.',
          `A month matches when the bank and our data are within ${formatRupees(MATCH_WITHIN)}.`,
          <>Other reasons for a gap: cash the courier hasn&apos;t paid over yet, delivery charges, loan payments, or the owner putting money in or taking it out.</>,
          "Saving a month's balance also locks its statement, which keeps the figures as they were that day. Correcting the balance later changes only the balance.",
          'Months follow Nepal time, as on the Data page.',
        ]}
      />
    </div>
  )
}
