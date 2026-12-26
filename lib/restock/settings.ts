'use server'

import { revalidatePath } from 'next/cache'
import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { expireReports } from '@/lib/reports/cacheTags'

// The same limits as the restock_settings checks in migration 0023.
const LIMITS = {
  lead_weeks: { min: 0, max: 26 },
  cover_weeks: { min: 0.5, max: 52 },
  safety_weeks: { min: 0, max: 26 },
} as const

export type RestockSettingsInput = { lead_weeks: number; cover_weeks: number; safety_weeks: number }

// Saves the weeks the Restock page plans around. Returns an error message
// for staff, or null when saved.
export async function saveRestockSettings(input: RestockSettingsInput): Promise<string | null> {
  await requireUser()
  const values: Record<string, number> = {}
  for (const [key, { min, max }] of Object.entries(LIMITS)) {
    const value = Number((input as Record<string, unknown>)?.[key])
    if (!Number.isFinite(value) || value < min || value > max) return `Weeks must be between ${min} and ${max}.`
    values[key] = Math.round(value * 10) / 10
  }
  const supabase = createServiceClient()
  const { error } = await supabase
    .from('restock_settings')
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq('id', true)
  if (error) return `Couldn't save: ${error.message}`
  expireReports('stock')
  revalidatePath('/finance/restock')
  return null
}
