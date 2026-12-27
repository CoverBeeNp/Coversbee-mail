'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'

// paidOn is null while the business still owes it.
export type Repayment = { expenseId: string; paidOn: string | null }

// Migration 0025 can reach the database after the app does.
const MISSING_TABLE = ['42P01', 'PGRST205']

export async function listRepayments(): Promise<Repayment[]> {
  await requireUser()
  const { data, error } = await createServiceClient().from('expense_repayments').select('expense_id, paid_on')
  if (error) {
    if (MISSING_TABLE.includes(error.code)) return []
    throw new Error(`Failed to load what is owed back: ${error.message}`)
  }
  return data.map((row) => ({ expenseId: row.expense_id, paidOn: row.paid_on }))
}

// Marks an expense as owed back, or paid back on a day, or neither. Returns
// what went wrong, or null.
export async function saveRepayment(expenseId: string, owed: boolean, paidOn: string | null): Promise<string | null> {
  await requireUser()
  if (paidOn !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)))) return 'Pick the day it was paid back.'
  const table = createServiceClient().from('expense_repayments')
  const { error } = owed
    ? await table.upsert({ expense_id: expenseId, paid_on: paidOn, updated_at: new Date().toISOString() })
    : await table.delete().eq('expense_id', expenseId)
  if (!error) return null
  if (MISSING_TABLE.includes(error.code)) return owed ? "This can't be saved yet: the database is missing the repayments update." : null
  return `Couldn't save the repayment: ${error.message}`
}
