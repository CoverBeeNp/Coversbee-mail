import { BankBalanceCard } from './BankBalanceCard'
import { DateRangeFilter } from './DateRangeFilter'

export function DashboardTopBar({
  from,
  to,
  bankBalance,
}: {
  from?: string
  to?: string
  bankBalance: number
}) {
  return (
    <div className="card flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
      <BankBalanceCard amount={bankBalance} />
      <div className="flex flex-col gap-4 lg:min-w-[480px]">
        <DateRangeFilter from={from} to={to} />
        {/* Every day since the first order, whatever range is picked above. */}
        <a href="/api/data/daily-metrics" className="btn-outline self-start" download>
          Download daily figures (CSV)
        </a>
      </div>
    </div>
  )
}
