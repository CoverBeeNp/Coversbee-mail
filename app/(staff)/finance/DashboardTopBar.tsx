import { PageNotes } from '../PageNotes'
import { BankBalanceCard } from './BankBalanceCard'
import { DateRangeFilter } from './DateRangeFilter'

export function DashboardTopBar({ from, to, bankBalance, notes }: { notes: string[]; from?: string; to?: string; bankBalance: number }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-bold text-ink">Data</h1>
          <PageNotes notes={notes} />
        </div>
        <BankBalanceCard amount={bankBalance} />
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <DateRangeFilter from={from} to={to} />
        {/* Every day since the first order, whatever range is picked. */}
        <a href="/api/data/daily-metrics" className="btn-outline" download>Download daily figures (CSV)</a>
      </div>
    </>
  )
}
