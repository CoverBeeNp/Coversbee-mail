import { normalizeKey } from '@/lib/analytics/nameGrouping'

// What staff type in "Payment by" when the business itself paid.
export const BUSINESS_PAYER = 'Coversbee'

export type PaidExpense = { id: string; amount: number; expense_date: string; paid_by: string | null }
type Repaid = { expenseId: string; paidOn: string | null }

// No name given counts as the business.
export function isBusinessPayer(paidBy: string | null): boolean {
  return !paidBy?.trim() || normalizeKey(paidBy) === normalizeKey(BUSINESS_PAYER)
}

// Expenses people paid themselves count in profit but don't leave the bank
// until they are paid back. byOthers is by the month of the expense, paidBack
// by the month the money was returned.
export type BankTiming = { byOthers: Map<string, number>; paidBack: Map<string, number>; owed: { name: string; amount: number }[] }

export function bankTiming(expenses: PaidExpense[], repayments: Repaid[]): BankTiming {
  const repaidOn = new Map(repayments.map((r) => [r.expenseId, r.paidOn]))
  const byOthers = new Map<string, number>()
  const paidBack = new Map<string, number>()
  const owed = new Map<string, { name: string; amount: number }>()
  for (const { id, amount, expense_date, paid_by } of expenses) {
    if (isBusinessPayer(paid_by)) continue
    const month = expense_date.slice(0, 7)
    byOthers.set(month, (byOthers.get(month) ?? 0) + Number(amount))
    const paidOn = repaidOn.get(id)
    if (paidOn) paidBack.set(paidOn.slice(0, 7), (paidBack.get(paidOn.slice(0, 7)) ?? 0) + Number(amount))
    if (paidOn === null) {
      const name = paid_by!.trim()
      const person = owed.get(normalizeKey(name)) ?? { name, amount: 0 }
      person.amount += Number(amount)
      owed.set(normalizeKey(name), person)
    }
  }
  return { byOthers, paidBack, owed: [...owed.values()].sort((a, b) => b.amount - a.amount) }
}
