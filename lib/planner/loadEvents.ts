import { createServiceClient } from '@/lib/supabase/server'
import { addDays } from '@/lib/nepaliCalendar'
import { MATCH_DAYS } from './matchOffers'
import type { PlannerEvent } from './events'

// Migration 0030 can reach the database after the app does.
export const MISSING_TABLE = ['42P01', 'PGRST205']

// Events from a little before today on, skipped ones included: an offer that
// just ended has to find the event it was for, not the next one. Null when the
// table isn't there yet. Call only after requireUser().
export async function loadEvents(today: string): Promise<PlannerEvent[] | null> {
  const { data, error } = await createServiceClient()
    .from('events')
    .select('id, name, starts_on, ends_on, date_confirmed, note, skipped, added_by_staff')
    .gte('ends_on', addDays(today, -3 * MATCH_DAYS))
    .order('starts_on')
  if (error) {
    if (MISSING_TABLE.includes(error.code)) return null
    throw new Error(`Failed to load events: ${error.message}`)
  }
  return data.map((row) => ({
    id: row.id, name: row.name, startsOn: row.starts_on, endsOn: row.ends_on, toConfirm: !row.date_confirmed, note: row.note, skipped: row.skipped, addedByStaff: row.added_by_staff,
  }))
}
