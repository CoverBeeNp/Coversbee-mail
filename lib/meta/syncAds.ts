import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdAccount, getDailyAdInsights, MetaApiError, type MetaInsightRow } from './client'

// Same start as the Blanxer history. Meta keeps 37 months, so the later of the two applies.
const HISTORY_START = '2025-01-01'
const META_HISTORY_MONTHS = 37
// Meta may revise figures until they are 28 days old.
const REFRESH_DAYS = 28
const STALE_AFTER_MS = 6 * 60 * 60 * 1000
const UPSERT_BATCH = 500

export type AdsSyncResult = {
  status: 'synced' | 'skipped' | 'not_configured'
  rows: number
  remainingMonths: number
  errors: string[]
  currency: string | null
  timezoneName: string | null
}

type SyncState = {
  ad_account_id: string | null
  settled_through: string | null
  last_synced_at: string | null
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// Today's date where the ad account is, since Meta's days are the account's days.
export function todayIn(timezoneName: string | null, now: Date): string {
  if (!timezoneName) return now.toISOString().slice(0, 10)
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezoneName, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

export function earliestMetaDay(today: string): string {
  const [year, month, day] = today.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1 - META_HISTORY_MONTHS, day + 1))
  return date.toISOString().slice(0, 10)
}

// Calendar-month pieces from `since` to `until`, both included, so one call
// never asks Meta for too much at once.
export function monthRanges(since: string, until: string): { since: string; until: string }[] {
  const ranges: { since: string; until: string }[] = []
  let start = since
  while (start <= until) {
    const [year, month] = start.split('-').map(Number)
    const monthEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
    const end = monthEnd < until ? monthEnd : until
    ranges.push({ since: start, until: end })
    start = addDays(end, 1)
  }
  return ranges
}

function toRawRows(adAccountId: string, rows: MetaInsightRow[], now: Date) {
  return rows
    .filter((row) => typeof row.ad_id === 'string' && typeof row.date_start === 'string')
    .map((row) => ({
      ad_account_id: adAccountId,
      ad_id: row.ad_id,
      day: row.date_start,
      payload: row,
      fetched_at: now.toISOString(),
    }))
}

// Saves Meta's daily figures per boost into raw_meta_ad_insights. The first
// run reads the whole history, month by month; later runs read from where
// figures were last settled. Stops at `deadline` or when Meta throttles, and
// carries on from there next time. Never writes to Meta.
export async function syncMetaAds(
  supabase: SupabaseClient,
  options: { token: string | undefined; adAccountId: string | undefined; now: Date; deadline?: number; force?: boolean }
): Promise<AdsSyncResult> {
  const { token, adAccountId, now } = options
  const result: AdsSyncResult = { status: 'not_configured', rows: 0, remainingMonths: 0, errors: [], currency: null, timezoneName: null }
  if (!token || !adAccountId) return result

  const { data: state, error: stateError } = await supabase
    .from('meta_ads_sync_state')
    .select('ad_account_id, settled_through, last_synced_at')
    .eq('id', true)
    .single<SyncState>()
  if (stateError) throw new Error(`Failed to read the Meta sync state: ${stateError.message}`)

  if (!options.force && state.last_synced_at && now.getTime() - new Date(state.last_synced_at).getTime() < STALE_AFTER_MS) {
    return { ...result, status: 'skipped' }
  }

  const account = await getAdAccount(token, adAccountId)
  result.currency = account.currency
  result.timezoneName = account.timezoneName

  const today = todayIn(account.timezoneName, now)
  const refreshFrom = addDays(today, -(REFRESH_DAYS - 1))
  const historyStart = HISTORY_START > earliestMetaDay(today) ? HISTORY_START : earliestMetaDay(today)
  // A different ad account starts again from the beginning.
  const settled = state.ad_account_id === adAccountId ? state.settled_through : null
  const resumeFrom = settled ? addDays(settled, 1) : historyStart
  const since = resumeFrom < refreshFrom ? resumeFrom : refreshFrom

  const ranges = monthRanges(since < historyStart ? historyStart : since, today)
  let settledThrough = settled
  let done = 0
  for (const range of ranges) {
    if (options.deadline && Date.now() > options.deadline) break
    try {
      const rows = toRawRows(adAccountId, await getDailyAdInsights(token, adAccountId, range.since, range.until), now)
      for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
        const { error } = await supabase
          .from('raw_meta_ad_insights')
          .upsert(rows.slice(i, i + UPSERT_BATCH), { onConflict: 'ad_account_id,ad_id,day' })
        if (error) throw new Error(`Failed to save Meta figures: ${error.message}`)
      }
      result.rows += rows.length
      done++
      // Only days older than the refresh window count as settled.
      const lastSettled = range.until < refreshFrom ? range.until : addDays(refreshFrom, -1)
      if (!settledThrough || lastSettled > settledThrough) settledThrough = lastSettled
    } catch (err) {
      const message =
        err instanceof MetaApiError && err.isRateLimit
          ? 'Meta is limiting requests for now. The rest is read on a later sync.'
          : (err as Error).message
      result.errors.push(`${range.since} to ${range.until}: ${message}`)
      // Later months would only fill in around a gap, so stop here.
      break
    }
  }
  result.remainingMonths = ranges.length - done

  const finished = result.remainingMonths === 0 && result.errors.length === 0
  const { error: saveError } = await supabase
    .from('meta_ads_sync_state')
    .update({
      ad_account_id: adAccountId,
      currency: account.currency,
      timezone_name: account.timezoneName,
      settled_through: settledThrough,
      ...(finished ? { last_synced_at: now.toISOString() } : {}),
    })
    .eq('id', true)
  if (saveError) result.errors.push(`Failed to record the Meta sync: ${saveError.message}`)

  result.status = 'synced'
  return result
}
