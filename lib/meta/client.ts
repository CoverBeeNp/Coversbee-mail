// Read-only client for Meta's Marketing API, used with a system user token
// that has `ads_read` only. See docs/data-model.md and migration 0019.

// Marketing API v25.0 was the latest listed on 2026-12-11. Set META_API_VERSION
// to move without a code change when Meta retires it.
const DEFAULT_VERSION = 'v25.0'

// Fields read for each ad and day. Meta returns amounts and counts as strings.
const INSIGHT_FIELDS = [
  'campaign_id',
  'campaign_name',
  'adset_id',
  'ad_id',
  'ad_name',
  'spend',
  'impressions',
  'reach',
  'clicks',
  'inline_link_clicks',
  'actions',
  'date_start',
  'date_stop',
]

export type MetaInsightRow = { ad_id: string; date_start: string } & Record<string, unknown>
export type MetaAdAccount = { currency: string | null; timezoneName: string | null }

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly code: number | null
  ) {
    super(message)
  }

  // Meta's throttling codes: stop and try again later rather than retry now.
  get isRateLimit(): boolean {
    return this.code === 4 || this.code === 17 || this.code === 613 || this.code === 80000 || this.code === 80004
  }
}

function baseUrl(): string {
  return `https://graph.facebook.com/${process.env.META_API_VERSION || DEFAULT_VERSION}`
}

// The token goes in the Authorization header, never in a URL that might be logged.
async function getJson(url: string, token: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok || body.error) {
    const error = (body.error ?? {}) as { message?: string; code?: number }
    throw new MetaApiError(`Meta API: ${error.message ?? `request failed (${res.status})`}`, error.code ?? null)
  }
  return body
}

export function adAccountPath(adAccountId: string): string {
  return adAccountId.startsWith('act_') ? adAccountId : `act_${adAccountId}`
}

export async function getAdAccount(token: string, adAccountId: string): Promise<MetaAdAccount> {
  const body = await getJson(`${baseUrl()}/${adAccountPath(adAccountId)}?fields=currency,timezone_name`, token)
  return {
    currency: typeof body.currency === 'string' ? body.currency : null,
    timezoneName: typeof body.timezone_name === 'string' ? body.timezone_name : null,
  }
}

// Follows Meta's pages from `url` until there are no more.
async function getAllPages<T>(url: string, token: string): Promise<T[]> {
  const rows: T[] = []
  let next: string | null = url
  while (next) {
    const body = await getJson(next, token)
    if (Array.isArray(body.data)) rows.push(...(body.data as T[]))
    const paging = body.paging as { next?: string } | undefined
    next = typeof paging?.next === 'string' ? paging.next : null
  }
  return rows
}

function insightsUrl(adAccountId: string, since: string, until: string, fields: string[], extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({
    level: 'ad',
    time_increment: '1',
    time_range: JSON.stringify({ since, until }),
    fields: fields.join(','),
    limit: '500',
    ...extra,
  })
  return `${baseUrl()}/${adAccountPath(adAccountId)}/insights?${params}`
}

// Every ad's figures for each day from `since` to `until` (YYYY-MM-DD, both
// included), following Meta's pages until there are no more.
export async function getDailyAdInsights(
  token: string,
  adAccountId: string,
  since: string,
  until: string
): Promise<MetaInsightRow[]> {
  return getAllPages<MetaInsightRow>(insightsUrl(adAccountId, since, until, INSIGHT_FIELDS), token)
}

// Fields read for each ad, day, age band and gender. Meta can't split link
// clicks this way, and reach per group can't be added up, so fewer fields.
const AUDIENCE_FIELDS = ['ad_id', 'spend', 'impressions', 'reach', 'clicks', 'actions', 'date_start', 'date_stop']

export type MetaAudienceRow = MetaInsightRow & { age: string; gender: string }

// The same daily figures per ad, split by age band and gender ('female',
// 'male', 'unknown'). Meta leaves out groups too small to report.
export async function getDailyAudienceInsights(
  token: string,
  adAccountId: string,
  since: string,
  until: string
): Promise<MetaAudienceRow[]> {
  return getAllPages<MetaAudienceRow>(
    insightsUrl(adAccountId, since, until, AUDIENCE_FIELDS, { breakdowns: 'age,gender' }),
    token
  )
}

export type MetaAd = { id: string; name?: string; creative?: { body?: string } } & Record<string, unknown>

// Every ad in the account with its post caption (creative body). Meta's
// default list leaves out archived and deleted ads, which still have figures,
// so those are read in a second pass.
export async function getAds(token: string, adAccountId: string): Promise<MetaAd[]> {
  const fields = 'id,name,creative{body}'
  const current = new URLSearchParams({ fields, limit: '200' })
  const old = new URLSearchParams({
    fields,
    limit: '200',
    filtering: JSON.stringify([{ field: 'effective_status', operator: 'IN', value: ['ARCHIVED', 'DELETED'] }]),
  })
  const base = `${baseUrl()}/${adAccountPath(adAccountId)}/ads`
  const ads = [...(await getAllPages<MetaAd>(`${base}?${current}`, token)), ...(await getAllPages<MetaAd>(`${base}?${old}`, token))]
  const byId = new Map<string, MetaAd>()
  for (const ad of ads) if (typeof ad.id === 'string' && !byId.has(ad.id)) byId.set(ad.id, ad)
  return [...byId.values()]
}
