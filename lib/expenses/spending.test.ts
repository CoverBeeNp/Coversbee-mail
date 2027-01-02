import { describe, expect, it } from 'vitest'
import { categoryTotals, groupByMonth, matchesSpend, spendByMonth, type Spend } from './spending'

const row = (id: string, date: string, category: string, amount: number, paidBy = 'Coversbee', paidTo = 'Shop'): Spend => ({ id, date, category, amount, paidBy, paidTo, amountUsd: null, note: null, payBack: null, bills: [] })
const rows = [row('a', '2026-11-30', 'Stock', 100), row('b', '2026-11-02', 'Ads', 30, 'Asha', 'Meta'), row('c', '2026-09-10', 'Stock', 50, 'CoversBee ')]
const none = { category: null, paidBy: null, text: '' }

describe('spending', () => {
  it('filters by category, payer however it is typed, and words', () => {
    const ids = (filter: object) => rows.filter((r) => matchesSpend(r, { ...none, ...filter })).map((r) => r.id)
    expect(ids({})).toEqual(['a', 'b', 'c'])
    expect(ids({ category: 'Stock' })).toEqual(['a', 'c'])
    expect(ids({ paidBy: 'Coversbee' })).toEqual(['a', 'c'])
    expect(ids({ text: ' meta' })).toEqual(['b'])
  })
  it('adds up categories, most first', () => {
    expect(categoryTotals(rows)).toEqual([{ name: 'Stock', total: 150, count: 2 }, { name: 'Ads', total: 30, count: 1 }])
  })
  it('keeps months with nothing in them', () => {
    expect(spendByMonth(rows, [rows[1]], '2026-09', '2026-11')).toEqual([
      { month: '2026-09', total: 50, picked: 0, rest: 50 },
      { month: '2026-10', total: 0, picked: 0, rest: 0 },
      { month: '2026-11', total: 130, picked: 30, rest: 100 },
    ])
  })
  it('groups entries by month, newest first', () => {
    expect(groupByMonth(rows).map((g) => [g.month, g.total, g.rows.length])).toEqual([['2026-11', 130, 2], ['2026-09', 50, 1]])
  })
})
