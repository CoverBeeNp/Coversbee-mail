// What a closed month's report says. The page works it out as staff type, and
// the server works it out again from the same function when they save.

import { BUSINESS_PAYER, isBusinessPayer, sumOwed, type Owed } from '@/lib/statements/paidBy'
import { normalizeKey } from '@/lib/analytics/nameGrouping'

export const PACKAGING_PER_ITEM = 20

// paidBack: ads someone else paid that the business pays back, so its own cost.
export type RecordedCost = { paidBack: boolean; what: string; amount: number; amountUsd?: number | null; paidBy: string | null; isAd: boolean; isCancelled: boolean }

// What the app already knows about the month.
export type MonthFacts = {
  month: string
  website: number
  staff: number
  outside: number
  orders: number
  units: number
  best: { name: string; units: number }[]
  cancelled: number
  returned: number
  productCost: number
  unitsWithoutCost: number
  // From Meta, in dollars.
  metaSpend: number
  // Expenses already entered for the month.
  costs: RecordedCost[]
  // Money returned this month to people who paid an expense themselves, ads aside.
  paidBack: number
  // Still to be paid back at the end of the month: ads, which come off the
  // balance, and everything else, which is only listed.
  adsOwed: Owed[]
  owed: Owed[]
  opening: number | null
  lastRevenue: number
  lastProfit: number | null
  target: number | null
  darazEntered: boolean
}

export type OtherCost = { what: string; categoryId: string; amount: number; paidBy: string }

// What staff add.
export type MonthAnswers = {
  daraz: number
  darazItems: number
  adsUsd: number
  adsRate: number
  adsPaidBy: string
  adsOwed: boolean
  // Empty when the ads are paid back to whoever paid them.
  adsRepayTo: string
  salary: number
  cancelledDelivery: number
  others: OtherCost[]
  packagingPerItem: number
  // The final balance, money still with NCM and Fonepay included.
  bank: number
  // How much of it NCM and Fonepay hold, which can build up over several months.
  courier: number
  // Costs above that hadn't left the bank by the last day, such as a salary
  // paid in the first days of the next month.
  unpaid: number
  nextTarget: number | null
  notes: string
}

export type NewCost = { kind: 'ads' | 'salary' | 'cancelled' | 'other'; what: string; amount: number; amountUsd: number | null; paidBy: string; categoryId: string | null; owed: boolean; repayTo: string | null }

const round = (value: number) => Math.round(value * 100) / 100

// The expenses closing the month will record. Ads are left out when the month
// already has some, so they can't count twice.
export function newCosts(facts: MonthFacts, answers: MonthAnswers): NewCost[] {
  const cost = (kind: NewCost['kind'], what: string, amount: number, more: Partial<NewCost> = {}): NewCost => ({ kind, what, amount: round(amount), amountUsd: null, paidBy: BUSINESS_PAYER, categoryId: null, owed: false, repayTo: null, ...more })
  const adsPaidBy = answers.adsPaidBy.trim() || BUSINESS_PAYER
  return [
    ...(facts.costs.some((c) => c.isAd) ? [] : [cost('ads', 'Instagram ads', answers.adsUsd * answers.adsRate, { amountUsd: round(answers.adsUsd), paidBy: adsPaidBy, owed: answers.adsOwed && !isBusinessPayer(adsPaidBy), repayTo: answers.adsRepayTo.trim() || null })]),
    cost('salary', 'Operator salary', answers.salary),
    cost('cancelled', 'Cancelled deliveries', answers.cancelledDelivery),
    ...answers.others.map((o) => cost('other', o.what.trim(), o.amount, { paidBy: o.paidBy.trim() || BUSINESS_PAYER, categoryId: o.categoryId })),
  ].filter((c) => c.amount > 0)
}

type Line = { what: string; amount: number }

export type MonthReport = {
  month: string
  sales: { total: number; website: number; staff: number; outside: number; last: number }
  running: { productCost: number; unitsWithoutCost: number; ads: number; adsUsd: number | null; adsRate: number | null; packaging: number; packagingPerItem: number; cancelledDelivery: number; total: number; profit: number; margin: number; lastProfit: number | null }
  orders: number
  units: number
  best: { name: string; units: number }[]
  cancelled: number
  returned: number
  bank: { opening: number | null; bank: number; courier: number; unpaid: number; closing: number; change: number | null; adsOwed: Owed[]; paid: Line[]; paidTotal: number; byOthers: Line[]; expected: number; gap: number | null; owed: Owed[] }
  target: number | null
  nextTarget: number | null
  notes: string
}

export function buildMonthReport(facts: MonthFacts, answers: MonthAnswers): MonthReport {
  const added = newCosts(facts, answers)
  const outside = facts.outside + (facts.darazEntered ? 0 : answers.daraz)
  const units = facts.units + (facts.darazEntered ? 0 : answers.darazItems)
  const total = round(facts.website + facts.staff + outside)

  const newAds = added.find((c) => c.kind === 'ads')
  const savedAds = facts.costs.filter((c) => c.isAd)
  const ads = newAds?.amount ?? savedAds.reduce((sum, c) => sum + c.amount, 0)
  // Known only when every ad expense has its dollars.
  const savedUsd = savedAds.length > 0 && savedAds.every((c) => c.amountUsd) ? round(savedAds.reduce((sum, c) => sum + c.amountUsd!, 0)) : null
  const packaging = units * answers.packagingPerItem
  const cancelledDelivery = facts.costs.filter((c) => c.isCancelled).reduce((sum, c) => sum + c.amount, 0) + answers.cancelledDelivery
  const runningTotal = round(facts.productCost + ads + packaging + cancelledDelivery)
  const profit = round(total - runningTotal)

  const costs = [...facts.costs, ...added.map((c) => ({ ...c, paidBack: c.owed }))]
  const ownCost = (c: { paidBy: string | null; paidBack: boolean }) => isBusinessPayer(c.paidBy) || c.paidBack
  const paid = costs.filter(ownCost).map((c) => ({ what: isBusinessPayer(c.paidBy) ? c.what : `${c.what}, first paid by ${c.paidBy!.trim()}`, amount: c.amount }))
  if (facts.paidBack > 0) paid.push({ what: 'Paid back to people who covered a cost', amount: facts.paidBack })
  const paidTotal = round(paid.reduce((sum, c) => sum + c.amount, 0))
  const adsOwed = facts.adsOwed.map((o) => ({ ...o }))
  for (const c of added.filter((c) => c.owed)) {
    const name = c.repayTo ?? c.paidBy
    const person = adsOwed.find((o) => normalizeKey(o.name) === normalizeKey(name))
    if (person) person.amount = round(person.amount + c.amount)
    else adsOwed.push({ name, amount: c.amount })
  }
  const closing = round(answers.bank - answers.unpaid - sumOwed(adsOwed))
  const change = facts.opening === null ? null : round(closing - facts.opening)
  const expected = round(total - paidTotal)

  return {
    month: facts.month,
    sales: { total, website: facts.website, staff: facts.staff, outside, last: facts.lastRevenue },
    running: {
      productCost: facts.productCost, unitsWithoutCost: facts.unitsWithoutCost, ads,
      adsUsd: newAds ? newAds.amountUsd : savedUsd, adsRate: newAds ? answers.adsRate : savedUsd ? round(ads / savedUsd) : null,
      packaging, packagingPerItem: answers.packagingPerItem, cancelledDelivery,
      total: runningTotal, profit, margin: total > 0 ? (profit / total) * 100 : 0, lastProfit: facts.lastProfit,
    },
    orders: facts.orders,
    units,
    best: facts.best,
    cancelled: facts.cancelled,
    returned: facts.returned,
    bank: {
      opening: facts.opening, bank: round(answers.bank - answers.courier), courier: answers.courier, unpaid: answers.unpaid, closing, change, adsOwed, paid, paidTotal,
      byOthers: costs.filter((c) => !ownCost(c)).map((c) => ({ what: `${c.what}, by ${c.paidBy!.trim()}`, amount: c.amount })),
      expected, gap: change === null ? null : round(change - expected),
      owed: facts.owed,
    },
    target: facts.target,
    nextTarget: answers.nextTarget,
    notes: answers.notes.trim(),
  }
}

// A report as stored, in today's shape. Ones saved before who is owed was kept
// hold only the total.
export function readReport(figures: unknown): MonthReport {
  const report = structuredClone(figures) as MonthReport
  const owed = report.bank.owed as Owed[] | number
  report.bank.adsOwed ??= []
  if (typeof owed === 'number') report.bank.owed = owed > 0 ? [{ name: 'whoever paid', amount: owed }] : []
  return report
}

// The same report from today's sales and expenses. What staff typed in when
// closing stays: the balance, packaging, next target and notes. The costs they
// added are in Expenses since then, so they come from there.
export function rebuildReport(facts: MonthFacts, old: MonthReport): MonthReport {
  return buildMonthReport(facts, {
    daraz: 0, darazItems: 0, adsUsd: 0, adsRate: 0, adsPaidBy: '', adsOwed: false, adsRepayTo: '', salary: 0, cancelledDelivery: 0, others: [],
    packagingPerItem: old.running.packagingPerItem, bank: old.bank.bank + old.bank.courier, courier: old.bank.courier, unpaid: old.bank.unpaid,
    nextTarget: old.nextTarget, notes: old.notes,
  })
}

// What is wrong with the answers, or null.
export function answersProblem(answers: MonthAnswers): string | null {
  const amounts = [answers.daraz, answers.darazItems, answers.adsUsd, answers.adsRate, answers.salary, answers.cancelledDelivery, answers.packagingPerItem, answers.courier, answers.unpaid, answers.nextTarget ?? 0, ...answers.others.map((o) => o.amount)]
  if (![...amounts, answers.bank].every((value) => typeof value === 'number' && Number.isFinite(value))) return 'Every amount has to be a number.'
  if (amounts.some((value) => value < 0)) return "Amounts can't be below zero."
  if (answers.courier > 0 && answers.courier > answers.bank) return "What is still with NCM and Fonepay is part of the final balance, so it can't be more than it."
  if (answers.adsUsd > 0 && answers.adsRate === 0) return 'Enter the rupees per dollar for ads.'
  if (answers.daraz > 0 && (!Number.isInteger(answers.darazItems) || answers.darazItems < 1)) return 'Enter how many items were sold on Daraz.'
  if (answers.others.some((o) => o.amount > 0 && (!o.what.trim() || !o.categoryId))) return 'Say what each other cost was for.'
  return null
}
