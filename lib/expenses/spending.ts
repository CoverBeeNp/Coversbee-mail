import type { Bill } from './billFiles'
import { normalizeKey } from '@/lib/analytics/nameGrouping'
import { nextMonthKey } from '@/lib/statements/monthKey'

// An expense as the Expenses page lists it.
export type Spend = {
  id: string
  date: string
  paidTo: string | null
  paidBy: string | null
  category: string
  amount: number
  amountUsd: number | null
  note: string | null
  payBack: string | null
  bills: Bill[]
}

export type SpendFilter = { category: string | null; paidBy: string | null; text: string }

export function matchesSpend(row: Spend, { category, paidBy, text }: SpendFilter): boolean {
  if (category && row.category !== category) return false
  if (paidBy && normalizeKey(row.paidBy ?? '') !== normalizeKey(paidBy)) return false
  const words = text.trim().toLowerCase()
  return !words || `${row.paidTo ?? ''} ${row.note ?? ''} ${row.category} ${row.paidBy ?? ''}`.toLowerCase().includes(words)
}

export function categoryTotals(rows: Spend[]): { name: string; total: number; count: number }[] {
  const totals = new Map<string, { name: string; total: number; count: number }>()
  for (const row of rows) {
    const entry = totals.get(row.category) ?? { name: row.category, total: 0, count: 0 }
    entry.total += row.amount
    entry.count += 1
    totals.set(row.category, entry)
  }
  return [...totals.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

export type SpendMonth = { month: string; total: number; picked: number; rest: number }

// Every month from `from` to `to`, quiet ones included. `picked` is the part
// that fits the filter.
export function spendByMonth(rows: Spend[], picked: Spend[], from: string, to: string): SpendMonth[] {
  const sum = (list: Spend[]) => {
    const totals = new Map<string, number>()
    for (const row of list) totals.set(row.date.slice(0, 7), (totals.get(row.date.slice(0, 7)) ?? 0) + row.amount)
    return totals
  }
  const [all, some] = [sum(rows), sum(picked)]
  const months: SpendMonth[] = []
  for (let month = from; month <= to; month = nextMonthKey(month)) {
    const total = all.get(month) ?? 0
    const part = some.get(month) ?? 0
    months.push({ month, total, picked: part, rest: total - part })
  }
  return months
}

// Newest month first, each with its entries and their total.
export function groupByMonth(rows: Spend[]): { month: string; total: number; rows: Spend[] }[] {
  const groups = new Map<string, Spend[]>()
  for (const row of rows) groups.set(row.date.slice(0, 7), [...(groups.get(row.date.slice(0, 7)) ?? []), row])
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, members]) => ({ month, rows: members, total: members.reduce((sum, row) => sum + row.amount, 0) }))
}
