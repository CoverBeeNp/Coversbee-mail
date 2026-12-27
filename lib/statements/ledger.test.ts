import { describe, expect, it } from 'vitest'
import { monthLedger } from './ledger'

const data = (month: string, revenue: number, expenses: number) => ({ month, revenue, expenses, profit: revenue - expenses, unitsSold: 0 })
const saved = (month: string, closingBalance: number, profit: number, returnAmount = 0) => ({ month, closingBalance, profit, returnAmount })

describe('monthLedger', () => {
  it('compares the change in the bank with revenue less expenses', () => {
    const rows = monthLedger(
      [data('2026-08', 9000, 4000), data('2026-09', 20000, 5000), data('2026-10', 10000, 30000)],
      [saved('2026-08', 50000, 5000), saved('2026-09', 65400, 15000), saved('2026-10', 40000, -20000)],
      '2026-10'
    )
    expect(rows.map((r) => [r.change, r.dataLeft, r.difference, r.matches])).toEqual([
      [null, 5000, null, false],
      [15400, 15000, 400, true],
      [-25400, -20000, -5400, false],
    ])
  })
  it('keeps quiet months, counts returns as money out and stops at the last month', () => {
    const rows = monthLedger([data('2025-12', 5000, 0), data('2026-02', 1000, 0), data('2026-03', 1, 0)], [saved('2026-02', 100, 700, 300)], '2026-02')
    expect(rows.map((r) => r.month)).toEqual(['2025-12', '2026-01', '2026-02'])
    expect(rows[2]).toMatchObject({ expenses: 300, dataLeft: 700, change: null, outOfDate: false })
  })
  it('flags a statement whose figures have changed since', () => {
    expect(monthLedger([data('2026-05', 900, 0)], [saved('2026-05', 1, 1000)], '2026-05')[0].outOfDate).toBe(true)
  })
  it('leaves out expenses someone else paid, without calling the statement out of date', () => {
    const rows = monthLedger([data('2026-10', 0, 0), data('2026-11', 50000, 134000)], [saved('2026-10', 200000, 0), saved('2026-11', 162600, -84000)], '2026-11', { byOthers: new Map([['2026-11', 46000]]), paidBack: new Map(), adsOwedAt: () => [] })
    expect(rows[1]).toMatchObject({ expenses: 88000, paidByOthers: 46000, dataLeft: -38000, difference: 600, matches: true, outOfDate: false })
  })
  it('takes money paid back out of the bank in its own month', () => {
    const rows = monthLedger([data('2026-11', 0, 0), data('2026-12', 80000, 0)], [saved('2026-11', 100000, 0), saved('2026-12', 140000, 80000)], '2026-12', { byOthers: new Map(), paidBack: new Map([['2026-12', 40000]]), adsOwedAt: () => [] })
    expect(rows[1]).toMatchObject({ paidBack: 40000, dataLeft: 40000, difference: 0, outOfDate: false })
  })
  it('takes ads owed off the balance, and agrees again in the month they are paid back', () => {
    const adsOwedAt = (month: string) => (month === '2026-12' ? [{ name: 'Asha', amount: 6000 }] : [])
    // 6,000 of December's ads leave the bank in January.
    const rows = monthLedger([data('2026-11', 0, 0), data('2026-12', 50000, 6000), data('2027-01', 20000, 0)], [saved('2026-11', 100000, 0), saved('2026-12', 150000, 44000), saved('2027-01', 164000, 20000)], '2027-01', { byOthers: new Map(), paidBack: new Map(), adsOwedAt })
    expect(rows[1]).toMatchObject({ savedBalance: 150000, endBalance: 144000, adsOwed: 6000, dataLeft: 44000, difference: 0 })
    expect(rows[2]).toMatchObject({ endBalance: 164000, change: 20000, difference: 0 })
  })
  it('is empty without figures', () => {
    expect(monthLedger([], [], '2026-05')).toEqual([])
  })
})
