'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'

// paidOn is null while the business still owes it, and repayTo when it goes to
// whoever paid the expense.
export type Repayment = { expenseId: string; paidOn: string | null; repayTo: string | null }

// Migrations 0025 and 0029 can reach the database after the app does.
const MISSING_TABLE = ['42P01', 'PGRST205']
const MISSING_COLUMN = 'PGRST204'

export async function listRepayments(): Promise<Repayment[]> {
  await requireUser()
  const { data, error } = await createServiceClient().from('expense_repayments').select('*')
  if (error) {
    if (MISSING_TABLE.includes(error.code)) return []
    throw new Error(`Failed to load what is owed back: ${error.message}`)
  }
  return data.map((row) => ({ expenseId: row.expense_id, paidOn: row.paid_on, repayTo: row.repay_to ?? null }))
}

// Marks an expense as owed back, or paid back on a day, or neither. Without
// repayTo, who it goes to stays as it was. Returns what went wrong, or null.
export async function saveRepayment(expenseId: string, owed: boolean, paidOn: string | null, repayTo?: string | null): Promise<string | null> {
  await requireUser()
  if (paidOn !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(Date.parse(paidOn)))) return 'Pick the day it was paid back.'
  const table = createServiceClient().from('expense_repayments')
  const { error } = owed
    ? await table.upsert({ expense_id: expenseId, paid_on: paidOn, ...(repayTo === undefined ? {} : { repay_to: repayTo?.trim() || null }), updated_at: new Date().toISOString() })
    : await table.delete().eq('expense_id', expenseId)
  if (!error) return null
  if (MISSING_TABLE.includes(error.code) || error.code === MISSING_COLUMN) return owed ? "This can't be saved yet: the database is missing the repayments update." : null
  return `Couldn't save the repayment: ${error.message}`
}
