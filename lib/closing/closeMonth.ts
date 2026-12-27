'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { expireReports } from '@/lib/reports/cacheTags'
import { nepalToday } from '@/lib/nepalTime'
import { buildStatement } from '@/lib/statements/buildStatement'
import { lastDayOf, nextMonthKey } from '@/lib/statements/monthKey'
import { sumOwed, type Owed } from '@/lib/statements/paidBy'
import type { Json } from '@/lib/database.types'
import { darazOrderNumber, loadClosingStart } from './loadFacts'
import { answersProblem, buildMonthReport, newCosts, type MonthAnswers, type MonthReport, type NewCost } from './monthReport'

const MISSING = ['42P01', '42883', 'PGRST202', 'PGRST205']
const CATEGORY: Record<Exclude<NewCost['kind'], 'other'>, string> = {
  ads: 'Marketing & Advertising',
  salary: 'Salary & Wages',
  cancelled: 'Courier & Logistics',
}
const PAID_TO: Record<Exclude<NewCost['kind'], 'other'>, string> = { ads: 'Instagram/Meta', salary: 'Operator', cancelled: 'Courier' }

export async function getMonthReport(month: string): Promise<{ report: MonthReport; closedAt: string } | null> {
  await requireUser()
  const { data, error } = await createServiceClient().from('month_reports').select('figures, closed_at').eq('month', month).maybeSingle()
  if (error) {
    if (MISSING.includes(error.code)) return null
    throw new Error(`Failed to load the report: ${error.message}`)
  }
  if (!data) return null
  const report = data.figures as unknown as MonthReport
  // Reports saved before who is owed was kept hold only the total.
  const owed = report.bank.owed as Owed[] | number
  report.bank.adsOwed ??= []
  if (typeof owed === 'number') report.bank.owed = owed > 0 ? [{ name: 'whoever paid', amount: owed }] : []
  return { report, closedAt: data.closed_at }
}

export async function listClosedMonths(): Promise<string[]> {
  await requireUser()
  const { data, error } = await createServiceClient().from('month_reports').select('month')
  if (error) {
    if (MISSING.includes(error.code)) return []
    throw new Error(`Failed to load the closed months: ${error.message}`)
  }
  return data.map((row) => row.month)
}

// Records the month's costs, Daraz sales, balance and report together. Returns
// what went wrong, or null.
export async function closeMonth(month: string, answers: MonthAnswers): Promise<string | null> {
  await requireUser()
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 'Pick a month.'
  if (month >= nepalToday(new Date()).slice(0, 7)) return "This month hasn't ended yet."
  const problem = answersProblem(answers)
  if (problem) return problem

  const supabase = createServiceClient()
  const [{ facts }, categories] = await Promise.all([loadClosingStart(supabase, month), supabase.from('expense_categories').select('id, name')])
  if (categories.error) return `Couldn't close the month: ${categories.error.message}`

  const report = buildMonthReport(facts, answers)
  const day = lastDayOf(month)
  const nameOf = new Map(categories.data.map((c) => [c.id, c.name]))
  const costs = []
  for (const cost of newCosts(facts, answers)) {
    const category = cost.kind === 'other' ? cost.categoryId : categories.data.find((c) => c.name === CATEGORY[cost.kind as keyof typeof CATEGORY])?.id
    if (!category || !nameOf.has(category)) return `Add the "${cost.kind === 'other' ? cost.what : CATEGORY[cost.kind]}" expense category first.`
    costs.push({
      category_id: category,
      amount: cost.amount,
      amount_usd: cost.amountUsd,
      expense_date: day,
      paid_to: cost.kind === 'other' ? cost.what : PAID_TO[cost.kind],
      paid_by: cost.paidBy,
      note: cost.kind === 'ads' ? `Ads for ${month} from Meta, at Rs ${answers.adsRate} a dollar` : cost.what,
      owed: cost.owed,
      repay_to: cost.repayTo,
    })
  }

  const items = [{ name: 'Daraz sale', color: null, variant: null, qty: answers.darazItems, unitPrice: answers.daraz / Math.max(1, answers.darazItems), lineTotal: answers.daraz }]
  // Midday in Nepal, so it falls in this month in any timezone.
  const createdAt = `${day}T06:15:00Z`
  const daraz = answers.daraz > 0 && !facts.darazEntered

  // Saved without taking off ads still to be paid back: Statements does that, so
  // paying them later, or marking them after the month is closed, stays right.
  const statement = await buildStatement(supabase, month, report.bank.closing + sumOwed(report.bank.adsOwed), 0, {
    orders: daraz ? [{ status: 'Delivered', total: answers.daraz, delivery_charge: 0, created_at: createdAt, parsed_items: items }] : [],
    expenses: costs.map((c) => ({ amount: c.amount, expense_date: c.expense_date, category: { name: nameOf.get(c.category_id)! } })),
  })

  const { error } = await supabase.rpc('close_month', {
    p: {
      month,
      next_month: nextMonthKey(month),
      costs,
      order: daraz ? { number: darazOrderNumber(month), total: answers.daraz, items, created_at: createdAt } : null,
      statement,
      figures: report,
      next_target: answers.nextTarget,
    } as unknown as Json,
  })
  if (error) {
    if (MISSING.includes(error.code)) return "Months can't be closed yet: the database is missing the month report update."
    if (error.message.includes('month already closed')) return 'This month is already closed.'
    return `Couldn't close the month, and nothing was saved: ${error.message}`
  }
  expireReports('orders', 'expenses')
  return null
}
