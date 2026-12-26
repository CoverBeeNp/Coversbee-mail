'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { nepalToday } from '@/lib/metrics/dailyMetrics'

// amount is 0 when there is no target. setIn is the month it was set, which is
// earlier than this one when it carries over.
export type SalesTarget = { amount: number; setIn: string }

// Migration 0024 can reach the database after the app does.
const MISSING_TABLE = ['42P01', 'PGRST205']

// This Nepal month's target: its own, or the latest one before it.
export async function getSalesTarget(): Promise<SalesTarget | null> {
  await requireUser()
  const { data, error } = await createServiceClient()
    .from('sales_targets')
    .select('month, amount')
    .lte('month', nepalToday(new Date()).slice(0, 7))
    .order('month', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) {
    if (MISSING_TABLE.includes(error.code)) return null
    throw new Error(`Failed to load the sales target: ${error.message}`)
  }
  return data ? { amount: Number(data.amount), setIn: data.month } : null
}

// Sets this month's target, and that of later months until it is changed.
// Earlier months keep theirs. Returns what went wrong, or null.
export async function saveSalesTarget(amount: number): Promise<string | null> {
  await requireUser()
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return 'Enter an amount of 0 or more.'
  const { error } = await createServiceClient()
    .from('sales_targets')
    .upsert({ month: nepalToday(new Date()).slice(0, 7), amount: Math.round(amount), updated_at: new Date().toISOString() })
  if (!error) return null
  if (MISSING_TABLE.includes(error.code)) return "Targets can't be saved yet: the database is missing the sales target update."
  return `Couldn't save the target: ${error.message}`
}
