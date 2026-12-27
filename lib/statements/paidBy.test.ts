import { describe, expect, it } from 'vitest'
import { bankTiming, otherPayers } from './paidBy'

const expense = (id: string, expense_date: string, amount: number, paid_by: string | null, isAd = false) => ({ id, expense_date, amount, paid_by, isAd })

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
      { expenseId: 'stock', paidOn: null, repayTo: null },
      { expenseId: 'older', paidOn: null, repayTo: null },
      { expenseId: 'ads', paidOn: '2026-12-05', repayTo: null },
      // Changed to the business after it was marked: nothing to pay back.
      { expenseId: 'own', paidOn: '2026-12-06', repayTo: null },
    ])
    expect([...paidBack]).toEqual([['2026-12', 6000]])
    expect(owed).toEqual([{ name: 'Asha', amount: 45000 }])
  })
  it('owes whoever was picked, as it stood at the end of a month', () => {
    const repayments = [
      { expenseId: 'stock', paidOn: '2026-12-20', repayTo: 'Bina' },
      { expenseId: 'older', paidOn: null, repayTo: null },
    ]
    expect(bankTiming(expenses, repayments, '2026-10').owed).toEqual([{ name: 'Asha', amount: 5000 }])
    expect(bankTiming(expenses, repayments, '2026-11').owed).toEqual([{ name: 'Bina', amount: 40000 }, { name: 'Asha', amount: 5000 }])
    expect(bankTiming(expenses, repayments, '2026-12').owed).toEqual([{ name: 'Asha', amount: 5000 }])
  })
  it('lists each person who has paid once, without the business', () => {
    expect(otherPayers([...expenses.map((e) => e.paid_by), 'Bina'])).toEqual(['Asha', 'Bina'])
  })
  it('counts ads being paid back as the cost of the business, and owes them until they are paid', () => {
    const ads = [expense('nov', '2026-11-30', 6000, 'Asha', true), expense('dec', '2026-12-31', 7000, 'Asha', true), expense('gift', '2026-12-31', 900, 'Asha', true)]
    const { byOthers, paidBack, owed, adsOwedAt } = bankTiming(ads, [
      { expenseId: 'nov', paidOn: '2027-01-05', repayTo: null },
      { expenseId: 'dec', paidOn: null, repayTo: 'Bina' },
    ])
    // Only the ads nobody pays back are left out.
    expect([...byOthers]).toEqual([['2026-12', 900]])
    expect([paidBack.size, owed]).toEqual([0, []])
    expect(['2026-10', '2026-11', '2026-12', '2027-01'].map((month) => adsOwedAt(month))).toEqual([
      [], [{ name: 'Asha', amount: 6000 }], [{ name: 'Bina', amount: 7000 }, { name: 'Asha', amount: 6000 }], [{ name: 'Bina', amount: 7000 }],
    ])
  })
})
