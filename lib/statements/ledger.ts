import type { MonthlySummary } from '@/lib/analytics/monthly'
import { sumOwed, type BankTiming } from './paidBy'
import { nextMonthKey, previousMonthKey } from './monthKey'

// A month matches when the bank moved within this many rupees of what the data
// says: orders paid a few days late always leave small gaps.
export const MATCH_WITHIN = 1000

export type SavedBalance = { month: string; closingBalance: number; returnAmount: number; profit: number }

export type LedgerMonth = {
  month: string
  revenue: number
  // What left the bank: paid by the business or paid back by it, returns included.
  expenses: number
  // Expenses someone paid themselves, which never left the bank.
  paidByOthers: number
  // Money returned this month to people who paid an expense themselves.
  paidBack: number
  // Revenue less the expenses that left the bank, as entered now, not as locked in the statement.
  dataLeft: number
  // What staff saved, less adsOwed: ads someone else paid that weren't paid back by then.
  endBalance: number | null
  savedBalance: number | null
  adsOwed: number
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
export function monthLedger(months: MonthlySummary[], saved: SavedBalance[], last: string, timing: Pick<BankTiming, 'byOthers' | 'paidBack' | 'adsOwedAt'> = { byOthers: new Map(), paidBack: new Map(), adsOwedAt: () => [] }): LedgerMonth[] {
  const data = new Map(months.map((m) => [m.month, m]))
  const balances = new Map(saved.map((s) => [s.month, s]))
  const first = [...data.keys(), ...balances.keys()].sort()[0]
  const net = (month: string) => {
    const saved = balances.get(month)
    return saved ? saved.closingBalance - sumOwed(timing.adsOwedAt(month)) : null
  }
  const rows: LedgerMonth[] = []
  for (let month = first; month && month <= last; month = nextMonthKey(month)) {
    const balance = balances.get(month)
    const revenue = data.get(month)?.revenue ?? 0
    // Returns typed in with the statement left the bank but aren't in Expenses.
    const allExpenses = (data.get(month)?.expenses ?? 0) + (balance?.returnAmount ?? 0)
    const paidByOthers = timing.byOthers.get(month) ?? 0
    const paidBack = timing.paidBack.get(month) ?? 0
    const expenses = allExpenses - paidByOthers + paidBack
    const dataLeft = revenue - expenses
    const endBalance = net(month)
    const before = net(previousMonthKey(month))
    const change = endBalance === null || before === null ? null : endBalance - before
    const difference = change === null ? null : change - dataLeft
    rows.push({
      month,
      revenue,
      expenses,
      paidByOthers,
      paidBack,
      dataLeft,
      endBalance,
      savedBalance: balance?.closingBalance ?? null,
      adsOwed: sumOwed(timing.adsOwedAt(month)),
      change,
      difference,
      matches: difference !== null && Math.abs(difference) <= MATCH_WITHIN,
      outOfDate: balance !== undefined && Math.abs(balance.profit - (revenue - allExpenses)) >= 1,
    })
  }
  return rows
}
