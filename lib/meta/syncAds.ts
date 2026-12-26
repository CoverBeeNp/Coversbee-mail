import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdAccount, getAds, getDailyAdInsights, getDailyAudienceInsights, MetaApiError, type MetaAd, type MetaInsightRow } from './client'
import { refreshAdProducts } from './adProducts'

// Same start as the Blanxer history. Meta keeps 37 months, so the later of the two applies.
const HISTORY_START = '2025-01-01'
const META_HISTORY_MONTHS = 37
// Meta may revise figures until they are 28 days old.
export const REFRESH_DAYS = 28
const STALE_AFTER_MS = 6 * 60 * 60 * 1000
const UPSERT_BATCH = 500

export type AdsSyncResult = {
  status: 'synced' | 'skipped' | 'not_configured'
  rows: number
  // Rows split by age band and gender (raw_meta_ad_audience).
  audienceRows: number
  // Ads whose caption was read on this run, and how many of all ads name a case design.
  ads: number
  matchedAds: number
  remainingMonths: number
  errors: string[]
  // One entry per ad account read on this run.
  accounts: { adAccountId: string; currency: string | null; timezoneName: string | null }[]
}

type AccountState = {
  settled_through: string | null
  audience_settled_through: string | null
  last_synced_at: string | null
}

// Two sets of figures are read per account, each with its own progress: the
// daily figures per ad, and the same split by age band and gender.
type Stream = {
  label: string
  table: 'raw_meta_ad_insights' | 'raw_meta_ad_audience'
  onConflict: string
  read: (token: string, adAccountId: string, since: string, until: string) => Promise<MetaInsightRow[]>
}

const INSIGHTS: Stream = {
  label: '',
  table: 'raw_meta_ad_insights',
  onConflict: 'ad_account_id,ad_id,day',
  read: getDailyAdInsights,
}

const AUDIENCE: Stream = {
  label: 'age and gender, ',
  table: 'raw_meta_ad_audience',
  onConflict: 'ad_account_id,ad_id,day,age,gender',
  read: getDailyAudienceInsights,
}

// META_AD_ACCOUNT_ID holds one ad account id, or several separated by commas.
export function parseAdAccountIds(value: string | undefined): string[] {
  return [...new Set((value ?? '').split(',').map((id) => id.trim().replace(/^act_/, '')).filter(Boolean))]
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
      // Audience rows also carry their age band and gender.
      ...(typeof row.age === 'string' && typeof row.gender === 'string' ? { age: row.age, gender: row.gender } : {}),
      payload: row,
      fetched_at: now.toISOString(),
    }))
}

function toAdRows(adAccountId: string, ads: MetaAd[], now: Date) {
  return ads.map((ad) => ({
    ad_id: ad.id,
    ad_account_id: adAccountId,
    name: typeof ad.name === 'string' ? ad.name : null,
    caption: typeof ad.creative?.body === 'string' ? ad.creative.body : null,
    payload: ad,
    fetched_at: now.toISOString(),
  }))
}

function errorMessage(err: unknown): string {
  return err instanceof MetaApiError && err.isRateLimit
    ? 'Meta is limiting requests for now. The rest is read on a later sync.'
    : (err as Error).message
}

function pastDeadline(deadline: number | undefined): boolean {
  return Boolean(deadline && Date.now() > deadline)
}

// Saves Meta's figures for each ad account in turn: daily figures per boost
// (raw_meta_ad_insights), the same split by age band and gender
// (raw_meta_ad_audience), and each boost's caption (meta_ads). The first run
// for an account reads its whole history, month by month; later runs read
// from where figures were last settled. Stops at `deadline` or when Meta
// throttles, and carries on from there next time. Then links every boost to
// the case design its caption names. Never writes to Meta.
export async function syncMetaAds(
  supabase: SupabaseClient,
  options: { token: string | undefined; adAccountIds: string[]; now: Date; deadline?: number; force?: boolean }
): Promise<AdsSyncResult> {
  const result: AdsSyncResult = {
    status: 'not_configured',
    rows: 0,
    audienceRows: 0,
    ads: 0,
    matchedAds: 0,
    remainingMonths: 0,
    errors: [],
    accounts: [],
  }
  if (!options.token || options.adAccountIds.length === 0) return result

  result.status = 'skipped'
  for (const adAccountId of options.adAccountIds) {
    const synced = await syncAccount(supabase, { ...options, token: options.token, adAccountId }, result)
    if (synced) result.status = 'synced'
  }

  // New captions or newly sold designs can change a match, so every boost is matched again.
  if (result.status === 'synced') {
    try {
      result.matchedAds = (await refreshAdProducts(supabase, options.now)).matched
    } catch (err) {
      result.errors.push(`Linking boosts to case designs: ${(err as Error).message}`)
    }
  }
  return result
}

// Returns false when the account's figures are recent enough to skip.
async function syncAccount(
  supabase: SupabaseClient,
  options: { token: string; adAccountId: string; now: Date; deadline?: number; force?: boolean },
  result: AdsSyncResult
): Promise<boolean> {
  const { token, adAccountId, now } = options

  const { data: state, error: stateError } = await supabase
    .from('meta_ad_accounts')
    .select('settled_through, audience_settled_through, last_synced_at')
    .eq('ad_account_id', adAccountId)
    .maybeSingle<AccountState>()
  if (stateError) throw new Error(`Failed to read the Meta sync state: ${stateError.message}`)

  if (!options.force && state?.last_synced_at && now.getTime() - new Date(state.last_synced_at).getTime() < STALE_AFTER_MS) {
    return false
  }

  let account
  try {
    account = await getAdAccount(token, adAccountId)
  } catch (err) {
    result.errors.push(`Ad account ${adAccountId}: ${(err as Error).message}`)
    return true
  }
  result.accounts.push({ adAccountId, currency: account.currency, timezoneName: account.timezoneName })

  const today = todayIn(account.timezoneName, now)
  const streamOptions = { ...options, today, refreshFrom: addDays(today, -(REFRESH_DAYS - 1)) }

  const insights = await syncStream(supabase, INSIGHTS, state?.settled_through ?? null, streamOptions, result)
  result.rows += insights.rows

  // Age and gender and the captions are read only once the main figures are
  // complete, so a long first read or a throttled Meta never holds those up,
  // and a throttled Meta isn't asked again on the same run.
  const audienceSettled = state?.audience_settled_through ?? null
  const audience = insights.finished
    ? await syncStream(supabase, AUDIENCE, audienceSettled, streamOptions, result)
    : { rows: 0, finished: false, settledThrough: audienceSettled }
  result.audienceRows += audience.rows

  let adsRead = false
  if (insights.finished && !pastDeadline(options.deadline)) {
    try {
      const rows = toAdRows(adAccountId, await getAds(token, adAccountId), now)
      for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
        const { error } = await supabase.from('meta_ads').upsert(rows.slice(i, i + UPSERT_BATCH), { onConflict: 'ad_id' })
        if (error) throw new Error(`Failed to save Meta ads: ${error.message}`)
      }
      result.ads += rows.length
      adsRead = true
    } catch (err) {
      result.errors.push(`Ad account ${adAccountId}, captions: ${errorMessage(err)}`)
    }
  }

  const finished = insights.finished && audience.finished && adsRead
  const { error: saveError } = await supabase.from('meta_ad_accounts').upsert(
    {
      ad_account_id: adAccountId,
      currency: account.currency,
      timezone_name: account.timezoneName,
      settled_through: insights.settledThrough,
      audience_settled_through: audience.settledThrough,
      ...(finished ? { last_synced_at: now.toISOString() } : {}),
    },
    { onConflict: 'ad_account_id' }
  )
  if (saveError) result.errors.push(`Failed to record the Meta sync: ${saveError.message}`)
  return true
}

// Reads one set of figures month by month, from the day after it was last
// settled (or the start of the history) to today, always including the last
// 28 days. Stops at the deadline or the first failure: later months would
// only fill in around a gap.
async function syncStream(
  supabase: SupabaseClient,
  stream: Stream,
  settled: string | null,
  options: { token: string; adAccountId: string; now: Date; deadline?: number; today: string; refreshFrom: string },
  result: AdsSyncResult
): Promise<{ rows: number; finished: boolean; settledThrough: string | null }> {
  const { token, adAccountId, now, today, refreshFrom } = options
  const historyStart = HISTORY_START > earliestMetaDay(today) ? HISTORY_START : earliestMetaDay(today)
  const resumeFrom = settled ? addDays(settled, 1) : historyStart
  const since = resumeFrom < refreshFrom ? resumeFrom : refreshFrom

  const ranges = monthRanges(since < historyStart ? historyStart : since, today)
  let settledThrough = settled
  let rowCount = 0
  let done = 0
  let failed = false
  for (const range of ranges) {
    if (pastDeadline(options.deadline)) break
    try {
      const rows = toRawRows(adAccountId, await stream.read(token, adAccountId, range.since, range.until), now)
      for (let i = 0; i < rows.length; i += UPSERT_BATCH) {
        const { error } = await supabase.from(stream.table).upsert(rows.slice(i, i + UPSERT_BATCH), { onConflict: stream.onConflict })
        if (error) throw new Error(`Failed to save Meta figures: ${error.message}`)
      }
      rowCount += rows.length
      done++
      // Only days older than the refresh window count as settled.
      const lastSettled = range.until < refreshFrom ? range.until : addDays(refreshFrom, -1)
      if (!settledThrough || lastSettled > settledThrough) settledThrough = lastSettled
    } catch (err) {
      result.errors.push(`Ad account ${adAccountId}, ${stream.label}${range.since} to ${range.until}: ${errorMessage(err)}`)
      failed = true
      break
    }
  }
  result.remainingMonths += ranges.length - done
  return { rows: rowCount, finished: done === ranges.length && !failed, settledThrough }
}
