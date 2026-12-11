// Read-only client for Meta's Marketing API, used with a system user token
// that has `ads_read` only. See docs/data-model.md and migration 0019.

// Marketing API v25.0 was the latest listed on 2026-12-11. Set META_API_VERSION
// to move without a code change when Meta retires it.
const DEFAULT_VERSION = 'v25.0'

// Fields read for each ad and day. Meta returns amounts and counts as strings.
export const INSIGHT_FIELDS = [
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

// Every ad's figures for each day from `since` to `until` (YYYY-MM-DD, both
// included), following Meta's pages until there are no more.
export async function getDailyAdInsights(
  token: string,
  adAccountId: string,
  since: string,
  until: string
): Promise<MetaInsightRow[]> {
  const params = new URLSearchParams({
    level: 'ad',
    time_increment: '1',
    time_range: JSON.stringify({ since, until }),
    fields: INSIGHT_FIELDS.join(','),
    limit: '500',
  })
  const rows: MetaInsightRow[] = []
  let url: string | null = `${baseUrl()}/${adAccountPath(adAccountId)}/insights?${params}`
  while (url) {
    const body = await getJson(url, token)
    const data = Array.isArray(body.data) ? (body.data as MetaInsightRow[]) : []
    rows.push(...data)
    const paging = body.paging as { next?: string } | undefined
    url = typeof paging?.next === 'string' ? paging.next : null
  }
  return rows
}
