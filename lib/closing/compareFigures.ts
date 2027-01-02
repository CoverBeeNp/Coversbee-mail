import type { MonthReport } from './monthReport'

type Totals = { revenue: number; expenses: number; profit: number }
export type FigureChange = { label: string; before: number; after: number }

// What updating a month would change, in the order of the report. Differences
// under a paisa are rounding.
export function compareFigures(before: { statement: Totals; report: MonthReport | null }, after: { statement: Totals; report: MonthReport | null }): FigureChange[] {
  const rows: FigureChange[] = []
  const add = (label: string, from: number | null, to: number | null) => {
    if (Math.abs((from ?? 0) - (to ?? 0)) >= 0.01) rows.push({ label, before: from ?? 0, after: to ?? 0 })
  }
  add('Sales', before.statement.revenue, after.statement.revenue)
  const [a, b] = [before.report, after.report]
  if (a && b) {
    add('Product cost', a.running.productCost, b.running.productCost)
    add('Ads', a.running.ads, b.running.ads)
    add('Packaging', a.running.packaging, b.running.packaging)
    add('Cancelled deliveries', a.running.cancelledDelivery, b.running.cancelledDelivery)
    add('Profit after product cost, ads and packaging', a.running.profit, b.running.profit)
    add('Costs that left the bank', a.bank.paidTotal, b.bank.paidTotal)
    add('Gap between the bank and our data', a.bank.gap, b.bank.gap)
  }
  add('All expenses in the month', before.statement.expenses, after.statement.expenses)
  add('Sales less all expenses', before.statement.profit, after.statement.profit)
  return rows
}
