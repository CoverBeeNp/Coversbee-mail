import { describe, expect, it } from 'vitest'
import { bankTiming } from './paidBy'

const expense = (id: string, expense_date: string, amount: number, paid_by: string | null) => ({ id, expense_date, amount, paid_by })

describe('bankTiming', () => {
  const expenses = [
    expense('stock', '2026-11-09', 40000, 'Asha'),
    expense('ads', '2026-11-30', 6000, 'asha '),
    expense('own', '2026-11-09', 80000, 'Coversbee'),
    expense('caps', '2026-11-10', 5, ' CoversBee '),
    expense('blank', '2026-11-11', 7, null),
    expense('older', '2026-10-04', 5000, 'Asha'),
  ]
  it('adds up what people paid themselves, by month', () => {
    const { byOthers, paidBack, owed } = bankTiming(expenses, [])
    expect([...byOthers]).toEqual([['2026-11', 46000], ['2026-10', 5000]])
    expect([paidBack.size, owed]).toEqual([0, []])
  })
  it('takes the money out in the month it was paid back, and lists what is still owed', () => {
    const { paidBack, owed } = bankTiming(expenses, [
      { expenseId: 'stock', paidOn: null },
      { expenseId: 'older', paidOn: null },
      { expenseId: 'ads', paidOn: '2026-12-05' },
      // Changed to the business after it was marked: nothing to pay back.
      { expenseId: 'own', paidOn: '2026-12-06' },
    ])
    expect([...paidBack]).toEqual([['2026-12', 6000]])
    expect(owed).toEqual([{ name: 'Asha', amount: 45000 }])
  })
})
