import { normalizeKey } from '@/lib/analytics/nameGrouping'

// What staff type in "Payment by" when the business itself paid.
export const BUSINESS_PAYER = 'Coversbee'

export type PaidExpense = { id: string; amount: number; expense_date: string; paid_by: string | null; isAd: boolean }
export type AdCostRow = { category: { name: string } | null; paid_to: string | null; note: string | null }
type Repaid = { expenseId: string; paidOn: string | null; repayTo: string | null }
export type Owed = { name: string; amount: number }

const AD = /\b(ads?|meta|instagram|facebook|boosts?)\b/i

export const isAdCost = (row: AdCostRow) => row.category?.name === 'Marketing & Advertising' && AD.test(`${row.paid_to ?? ''} ${row.note ?? ''}`)

// No name given counts as the business.
export function isBusinessPayer(paidBy: string | null): boolean {
  return !paidBy?.trim() || normalizeKey(paidBy) === normalizeKey(BUSINESS_PAYER)
}

// When expenses people paid themselves reach the bank balance.
// - Ads the business pays back count as its own cost in the month of the ads,
//   and adsOwedAt() is what to take off the balance until they are paid back.
// - Anything else stays out of the bank until the day it is paid back.
// byOthers is by the month of the expense, paidBack by the month the money was
// returned. owed is everything but ads still to be paid back, now or as it
// stood at the end of a month.
export type BankTiming = { byOthers: Map<string, number>; paidBack: Map<string, number>; owed: Owed[]; adsOwedAt: (month: string) => Owed[] }

type Marked = { name: string; amount: number; month: string; paidOn: string | null }

const total = (map: Map<string, number>, key: string, amount: number) => map.set(key, (map.get(key) ?? 0) + amount)

function stillOwed(marked: Marked[], atEndOf?: string): Owed[] {
  const people = new Map<string, Owed>()
  for (const { name, amount, month, paidOn } of marked) {
    if (atEndOf ? month > atEndOf || (paidOn !== null && paidOn.slice(0, 7) <= atEndOf) : paidOn !== null) continue
    const person = people.get(normalizeKey(name)) ?? { name, amount: 0 }
    person.amount += amount
    people.set(normalizeKey(name), person)
  }
  return [...people.values()].sort((a, b) => b.amount - a.amount)
}

export function bankTiming(expenses: PaidExpense[], repayments: Repaid[], atEndOf?: string): BankTiming {
  const repaid = new Map(repayments.map((r) => [r.expenseId, r]))
  const byOthers = new Map<string, number>()
  const paidBack = new Map<string, number>()
  const ads: Marked[] = []
  const rest: Marked[] = []
  for (const { id, amount, expense_date, paid_by, isAd } of expenses) {
    if (isBusinessPayer(paid_by)) continue
    const month = expense_date.slice(0, 7)
    const repayment = repaid.get(id)
    const marked = repayment && { name: repayment.repayTo ?? paid_by!.trim(), amount: Number(amount), month, paidOn: repayment.paidOn }
    if (isAd && marked) {
      ads.push(marked)
      continue
    }
    total(byOthers, month, Number(amount))
    if (!marked) continue
    rest.push(marked)
    if (marked.paidOn) total(paidBack, marked.paidOn.slice(0, 7), marked.amount)
  }
  return { byOthers, paidBack, owed: stillOwed(rest, atEndOf), adsOwedAt: (month) => stillOwed(ads, month) }
}

export const sumOwed = (owed: Owed[]) => owed.reduce((sum, o) => sum + o.amount, 0)

// Everyone who has paid for the business, to pick from when paying back.
export function otherPayers(paidBy: (string | null)[]): string[] {
  const names = new Map<string, string>()
  for (const name of paidBy) if (!isBusinessPayer(name) && !names.has(normalizeKey(name!))) names.set(normalizeKey(name!), name!.trim())
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}
