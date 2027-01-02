import { describe, expect, it } from 'vitest'
import { compareFigures } from './compareFigures'
import { answersProblem, buildMonthReport, newCosts, readReport, rebuildReport, type MonthAnswers, type MonthFacts } from './monthReport'

// A made-up month. Never put the store's real figures here: the repository is public.
const facts: MonthFacts = {
  month: '2026-11', website: 5000, staff: 45000, outside: 0, orders: 50, units: 60, best: [{ name: 'Silicon', units: 30 }],
  cancelled: 0, returned: 1, productCost: 15000, unitsWithoutCost: 0, metaSpend: 40,
  costs: [{ what: 'Stock', amount: 80000, paidBy: 'Coversbee', isAd: false, isCancelled: false, paidBack: false }, { what: 'Stock', amount: 40000, paidBy: 'Asha', isAd: false, isCancelled: false, paidBack: false }],
  paidBack: 0, adsOwed: [], owed: [{ name: 'Asha', amount: 40000 }], opening: 200000, lastRevenue: 60000, lastProfit: 30000, target: 55000, darazEntered: false,
}
const answers: MonthAnswers = {
  daraz: 600, darazItems: 1, adsUsd: 40, adsRate: 150, adsPaidBy: 'Asha', adsOwed: false, adsRepayTo: '', salary: 8000, cancelledDelivery: 0, others: [],
  packagingPerItem: 20, bank: 170600, courier: 0, unpaid: 8000, nextTarget: 60000, notes: ' Good month ',
}

describe('buildMonthReport', () => {
  it('adds up the whole month', () => {
    const report = buildMonthReport(facts, answers)
    expect(report.sales.total).toBe(50600)
    expect(report.running).toMatchObject({ ads: 6000, packaging: 1220, total: 22220, profit: 28380 })
    expect(report.running.margin).toBeCloseTo(56.1, 1)
    // The salary was paid the month after, so it was still in the bank.
    expect(report.bank).toMatchObject({ closing: 162600, change: -37400, paidTotal: 88000, expected: -37400, gap: 0, owed: [{ name: 'Asha', amount: 40000 }] })
    expect(report.bank.byOthers.map((c) => c.what)).toEqual(['Stock, by Asha', 'Instagram ads, by Asha'])
    expect(report.notes).toBe('Good month')
  })
  it('does not count ads or Daraz twice when they are already entered', () => {
    const entered = { ...facts, outside: 600, darazEntered: true, costs: [...facts.costs, { what: 'Ads', amount: 6000, paidBy: 'Asha', isAd: true, isCancelled: false, paidBack: false }] }
    expect(newCosts(entered, answers).map((c) => c.kind)).toEqual(['salary'])
    const report = buildMonthReport(entered, answers)
    expect([report.sales.total, report.units, report.running.ads]).toEqual([50600, 60, 6000])
  })
  it('counts cancelled deliveries already in Expenses in the running costs', () => {
    const entered = { ...facts, costs: [...facts.costs, { what: 'Courier', amount: 450, paidBy: 'Coversbee', isAd: false, isCancelled: true, paidBack: false }] }
    expect(buildMonthReport(entered, { ...answers, cancelledDelivery: 100 }).running.cancelledDelivery).toBe(550)
  })
  it('takes ads that are paid back off both the expected and the final balance', () => {
    const report = buildMonthReport(facts, { ...answers, adsOwed: true })
    expect(report.bank).toMatchObject({ closing: 156600, paidTotal: 94000, expected: -43400, gap: 0, adsOwed: [{ name: 'Asha', amount: 6000 }], owed: [{ name: 'Asha', amount: 40000 }] })
    expect(report.bank.byOthers.map((c) => c.what)).toEqual(['Stock, by Asha'])
    expect(buildMonthReport(facts, { ...answers, adsOwed: true, adsRepayTo: 'Bina' }).bank.adsOwed).toEqual([{ name: 'Bina', amount: 6000 }])
    // Nothing is owed when the business paid.
    expect(newCosts(facts, { ...answers, adsOwed: true, adsPaidBy: 'coversbee' })[0].owed).toBe(false)
  })
  it('counts ads already entered and paid back once, and other money paid back when it leaves', () => {
    const entered = { ...facts, adsOwed: [{ name: 'Asha', amount: 6000 }], costs: [...facts.costs, { what: 'Ads', amount: 6000, paidBy: 'Asha', isAd: true, isCancelled: false, paidBack: true }] }
    expect(buildMonthReport(entered, answers).bank).toMatchObject({ closing: 156600, paidTotal: 94000, gap: 0 })
    expect(buildMonthReport({ ...facts, paidBack: 40000, owed: [] }, answers).bank).toMatchObject({ paidTotal: 128000, owed: [] })
  })
  it('counts money still with the courier as part of the final balance', () => {
    const report = buildMonthReport(facts, { ...answers, courier: 20600 })
    expect(report.bank).toMatchObject({ bank: 150000, courier: 20600, closing: 162600, gap: 0 })
    expect(answersProblem({ ...answers, courier: 170601 })).toMatch(/part of the final balance/)
  })
  it('has no gap without a balance to start from', () => {
    expect(buildMonthReport({ ...facts, opening: null }, answers).bank).toMatchObject({ change: null, gap: null })
  })
})

describe('answersProblem', () => {
  it('checks what was typed', () => {
    expect(answersProblem(answers)).toBeNull()
    expect(answersProblem({ ...answers, bank: -500 })).toBeNull()
    expect(answersProblem({ ...answers, salary: -1 })).toMatch(/below zero/)
    expect(answersProblem({ ...answers, bank: NaN })).toMatch(/number/)
    expect(answersProblem({ ...answers, adsRate: 0 })).toMatch(/per dollar/)
    expect(answersProblem({ ...answers, darazItems: 0 })).toMatch(/Daraz/)
    expect(answersProblem({ ...answers, others: [{ what: '', categoryId: 'c', amount: 5, paidBy: '' }] })).toMatch(/what each/)
  })
})

describe('rebuildReport', () => {
  const closed = buildMonthReport(facts, { ...answers, courier: 20600 })
  // The costs closing the month recorded, with the ads since corrected.
  const since = (ads: number, usd: number | null = 40): MonthFacts => ({
    ...facts, outside: 600, units: 61, darazEntered: true,
    costs: [...facts.costs, { what: 'Meta', amount: ads, amountUsd: usd, paidBy: 'Asha', isAd: true, isCancelled: false, paidBack: false }, { what: 'Operator salary', amount: 8000, paidBy: 'Coversbee', isAd: false, isCancelled: false, paidBack: false }],
  })
  const totals = { revenue: 50600, expenses: 1, profit: 2 }
  const changes = (after: MonthFacts) => compareFigures({ statement: totals, report: closed }, { statement: totals, report: rebuildReport(after, closed) })

  it('gives the same figures when nothing has changed', () => {
    expect(changes(since(6000))).toEqual([])
    expect(rebuildReport(since(6000), closed)).toMatchObject({ bank: { gap: 0, courier: 20600, unpaid: 8000 }, running: { adsUsd: 40, adsRate: 150, packagingPerItem: 20 }, nextTarget: 60000, notes: 'Good month' })
  })
  it('takes in a corrected expense, and the rate from its dollars', () => {
    expect(changes(since(5800))).toEqual([{ label: 'Ads', before: 6000, after: 5800 }, { label: 'Profit after product cost, ads and packaging', before: 28380, after: 28580 }])
    expect(rebuildReport(since(5800), closed).running).toMatchObject({ adsUsd: 40, adsRate: 145 })
    expect(rebuildReport(since(5800, null), closed).running).toMatchObject({ adsUsd: null, adsRate: null })
  })
  it('reads a report saved when what is owed was only a total', () => {
    expect(readReport({ ...closed, bank: { ...closed.bank, owed: 500, adsOwed: undefined } }).bank).toMatchObject({ owed: [{ name: 'whoever paid', amount: 500 }], adsOwed: [] })
  })
})
