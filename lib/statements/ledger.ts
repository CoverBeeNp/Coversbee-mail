import type { MonthlySummary } from '@/lib/analytics/monthly'
import { nextMonthKey, previousMonthKey } from './monthKey'

// A month matches when the bank moved within this many rupees of what the data
// says: orders paid a few days late always leave small gaps.
export const MATCH_WITHIN = 1000

export type SavedBalance = { month: string; closingBalance: number; returnAmount: number; profit: number }

export type LedgerMonth = {
  month: string
  revenue: number
  expenses: number
  // Revenue less expenses as entered now, not as locked in the statement.
  dataLeft: number
  endBalance: number | null
  // From the balance at the end of the month before. Null until both are known.
  change: number | null
  // Change in the bank less what the data says. Above zero: more in the bank.
  difference: number | null
  matches: boolean
  // The data has changed since the statement was locked.
  outOfDate: boolean
}

// Every month from the first with figures or a balance up to `last`, oldest
// first, quiet months included so no month is skipped when balances are entered.
export function monthLedger(months: MonthlySummary[], saved: SavedBalance[], last: string): LedgerMonth[] {
  const data = new Map(months.map((m) => [m.month, m]))
  const balances = new Map(saved.map((s) => [s.month, s]))
  const first = [...data.keys(), ...balances.keys()].sort()[0]
  const rows: LedgerMonth[] = []
  for (let month = first; month && month <= last; month = nextMonthKey(month)) {
    const balance = balances.get(month)
    const revenue = data.get(month)?.revenue ?? 0
    // Returns typed in with the statement left the bank but aren't in Expenses.
    const expenses = (data.get(month)?.expenses ?? 0) + (balance?.returnAmount ?? 0)
    const dataLeft = revenue - expenses
    const before = balances.get(previousMonthKey(month))
    const change = balance && before ? balance.closingBalance - before.closingBalance : null
    const difference = change === null ? null : change - dataLeft
    rows.push({
      month,
      revenue,
      expenses,
      dataLeft,
      endBalance: balance?.closingBalance ?? null,
      change,
      difference,
      matches: difference !== null && Math.abs(difference) <= MATCH_WITHIN,
      outOfDate: balance !== undefined && Math.abs(balance.profit - dataLeft) >= 1,
    })
  }
  return rows
}
