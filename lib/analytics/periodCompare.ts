import type { DailyMetric } from '@/lib/metrics/dailyMetrics'

type DayTotals = Pick<DailyMetric, 'day' | 'orders' | 'revenue' | 'expenses' | 'units'>
export type PeriodTotals = { orders: number; revenue: number; expenses: number; profit: number; units: number }
export type Range = { from: string; to: string }

const DAY_MS = 24 * 60 * 60 * 1000

function parse(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

// The period to compare a range with. A range starting on the 1st goes back by
// whole months, so 1 to 25 December compares with 1 to 25 November. Any other
// range compares with the same number of days just before it.
export function previousRange({ from, to }: Range): Range {
  const start = parse(from)
  const end = parse(to)
  if (start.getUTCDate() !== 1) {
    const length = Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1
    return { from: iso(new Date(start.getTime() - length * DAY_MS)), to: iso(new Date(start.getTime() - DAY_MS)) }
  }
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1
  const target = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - months, 1))
  const targetLast = lastDayOfMonth(target.getUTCFullYear(), target.getUTCMonth())
  const wholeMonth = end.getUTCDate() === lastDayOfMonth(end.getUTCFullYear(), end.getUTCMonth())
  target.setUTCDate(wholeMonth ? targetLast : Math.min(end.getUTCDate(), targetLast))
  return { from: iso(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - months, 1))), to: iso(target) }
}

export function periodTotals(rows: DayTotals[], range: Range): PeriodTotals {
  const totals = { orders: 0, revenue: 0, expenses: 0, profit: 0, units: 0 }
  for (const row of rows) {
    const day = String(row.day)
    if (day < range.from || day > range.to) continue
    totals.orders += Number(row.orders ?? 0)
    totals.revenue += Number(row.revenue ?? 0)
    totals.expenses += Number(row.expenses ?? 0)
    totals.units += Number(row.units ?? 0)
  }
  totals.profit = totals.revenue - totals.expenses
  return totals
}

// "Up 12% on Nov 1 to Nov 25". Null when there is nothing to compare with.
export function changePercent(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null
}

export type PaceDay = { day: number; thisMonth: number | null; lastMonth: number | null }
export type MonthPace = { days: PaceDay[]; soFar: number; lastByNow: number; lastTotal: number; today: number }

// Sales added up day by day, this month against last month. `today` is the
// Nepal date, as YYYY-MM-DD.
export function monthPace(rows: Pick<DailyMetric, 'day' | 'revenue'>[], today: string): MonthPace {
  const [year, month, date] = today.split('-').map(Number)
  const lastStart = new Date(Date.UTC(year, month - 2, 1))
  const thisKey = today.slice(0, 7)
  const lastKey = iso(lastStart).slice(0, 7)
  const lastLength = lastDayOfMonth(lastStart.getUTCFullYear(), lastStart.getUTCMonth())
  const revenue = new Map(rows.map((row) => [String(row.day), Number(row.revenue ?? 0)]))
  const on = (key: string, day: number) => revenue.get(`${key}-${String(day).padStart(2, '0')}`) ?? 0

  let soFar = 0
  let lastTotal = 0
  let lastByNow = 0
  const days: PaceDay[] = []
  for (let day = 1; day <= Math.max(lastLength, lastDayOfMonth(year, month - 1)); day++) {
    if (day <= date) soFar += on(thisKey, day)
    if (day <= lastLength) lastTotal += on(lastKey, day)
    if (day === Math.min(date, lastLength)) lastByNow = lastTotal
    days.push({ day, thisMonth: day <= date ? soFar : null, lastMonth: day <= lastLength ? lastTotal : null })
  }
  return { days, soFar, lastByNow, lastTotal, today: date }
}
