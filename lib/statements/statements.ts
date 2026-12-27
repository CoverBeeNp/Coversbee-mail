'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import type { ProductPerformance } from '@/lib/analytics/products'
import type { ColorPerformance } from '@/lib/analytics/colorPerformance'
import type { DeviceModelPerformance } from '@/lib/analytics/deviceModels'
import type { ExpenseBreakdownRow } from '@/lib/analytics/expenseBreakdown'
import { nepalToday } from '@/lib/nepalTime'
import { buildStatement } from './buildStatement'
import { nextMonthKey } from './monthKey'

export type StatementSummary = {
  month: string
  revenue: number
  expenses: number
  profit: number
  marginPercent: number
  closingBalance: number
  returnAmount: number
  generatedAt: string
}

export type MonthlyStatement = StatementSummary & {
  prevMonthRevenue: number | null
  prevMonthProfit: number | null
  openingBalance: number | null
  balanceAsOf: string
  categoryBreakdown: ExpenseBreakdownRow[]
  topProducts: ProductPerformance[]
  topColors: ColorPerformance[]
  topDeviceModels: DeviceModelPerformance[]
  // Null until staff write some here. A closed month's report can hold its own.
  notes: string | null
}

type StatementRow = {
  month: string
  revenue: number
  expenses: number
  profit: number
  margin_percent: number
  prev_month_revenue: number | null
  prev_month_profit: number | null
  opening_balance: number | null
  closing_balance: number
  balance_as_of: string
  return_amount: number
  category_breakdown: ExpenseBreakdownRow[]
  top_products: ProductPerformance[]
  top_colors: ColorPerformance[]
  top_device_models: DeviceModelPerformance[]
  generated_at: string
  notes?: string | null
}

function fromRow(row: StatementRow): MonthlyStatement {
  return {
    month: row.month,
    revenue: row.revenue,
    expenses: row.expenses,
    profit: row.profit,
    marginPercent: row.margin_percent,
    prevMonthRevenue: row.prev_month_revenue,
    prevMonthProfit: row.prev_month_profit,
    openingBalance: row.opening_balance,
    closingBalance: row.closing_balance,
    balanceAsOf: row.balance_as_of,
    returnAmount: row.return_amount,
    categoryBreakdown: row.category_breakdown,
    topProducts: row.top_products,
    topColors: row.top_colors,
    topDeviceModels: row.top_device_models,
    generatedAt: row.generated_at,
    notes: row.notes ?? null,
  }
}

const SUMMARY_COLUMNS = 'month, revenue, expenses, profit, margin_percent, closing_balance, return_amount, generated_at'
// Migration 0029, which adds notes, can reach the database after the app does.
const MISSING_COLUMN = 'PGRST204'

export async function listStatements(): Promise<StatementSummary[]> {
  await requireUser()
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('monthly_statements').select(SUMMARY_COLUMNS).order('month', { ascending: false })
  if (error) throw error
  return (data as unknown as StatementRow[]).map((row) => ({
    month: row.month,
    revenue: row.revenue,
    expenses: row.expenses,
    profit: row.profit,
    marginPercent: row.margin_percent,
    closingBalance: row.closing_balance,
    returnAmount: row.return_amount,
    generatedAt: row.generated_at,
  }))
}

export async function getStatement(month: string): Promise<MonthlyStatement | null> {
  await requireUser()
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('monthly_statements').select('*').eq('month', month).maybeSingle()
  if (error) throw error
  return data ? fromRow(data as unknown as StatementRow) : null
}

export async function deleteStatement(month: string): Promise<void> {
  await requireUser()
  const supabase = createServiceClient()
  const { error } = await supabase.from('monthly_statements').delete().eq('month', month)
  if (error) throw error
}

// Saves the bank balance at the end of a month. The first time, it also locks
// that month's statement. After that only the balance changes: the statement's
// own figures stay as they were. Returns a message for staff, or null when saved.
export async function saveMonthEndBalance(month: string, balance: number, returnAmount = 0): Promise<string | null> {
  await requireUser()
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 'Pick a month.'
  if (month >= nepalToday(new Date()).slice(0, 7)) return "That month hasn't ended yet."
  if (typeof balance !== 'number' || !Number.isFinite(balance)) return 'Enter the balance as a number.'
  if (typeof returnAmount !== 'number' || !Number.isFinite(returnAmount) || returnAmount < 0) return "The return amount can't be below zero."

  const supabase = createServiceClient()
  const { data: updated, error } = await supabase.from('monthly_statements').update({ closing_balance: balance }).eq('month', month).select('month')
  if (error) return `Couldn't save: ${error.message}`
  if (updated.length === 0) {
    const { error: insertError } = await supabase.from('monthly_statements').insert(await buildStatement(supabase, month, balance, returnAmount))
    if (insertError) throw insertError
  }

  // The next month starts from this balance.
  const { error: nextError } = await supabase.from('monthly_statements').update({ opening_balance: balance }).eq('month', nextMonthKey(month))
  return nextError ? `Saved, but the next month's opening balance wasn't updated: ${nextError.message}` : null
}

// Saves the notes on a month's report. Returns what went wrong, or null.
export async function saveNotes(month: string, notes: string): Promise<string | null> {
  await requireUser()
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 'Pick a month.'
  if (typeof notes !== 'string' || notes.length > 5000) return 'Keep the notes under 5,000 characters.'
  const { data, error } = await createServiceClient().from('monthly_statements').update({ notes: notes.trim() }).eq('month', month).select('month')
  if (error) return error.code === MISSING_COLUMN ? "Notes can't be saved yet: the database is missing the notes update." : `Couldn't save the notes: ${error.message}`
  return data.length === 0 ? 'Save the balance for this month first.' : null
}
