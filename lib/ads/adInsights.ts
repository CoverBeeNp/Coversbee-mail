import { isWithinRange } from '@/lib/analytics/dateRange'
import type { DailyMetric } from '@/lib/metrics/dailyMetrics'
import type { Database } from '@/lib/database.types'

// Figures for the Ads & sales page. Ad spend stays in USD, as Meta reports it;
// sales are in rupees. Inputs are rows of daily_metrics and stg_ad_results
// (migration 0021). Numbers are read defensively in case one arrives as a string.

export type AdDay = {
  day: string
  revenue: number
  orders: number
  newCustomers: number
  websiteOrders: number
  staffOrders: number
  adSpend: number
  impressions: number
  clicks: number
  linkClicks: number
  conversations: number
  metaOrders: number
}

export type AdResultRow = Pick<
  Database['public']['Views']['stg_ad_results']['Row'],
  | 'day'
  | 'ad_account_id'
  | 'ad_id'
  | 'ad_name'
  | 'spend'
  | 'impressions'
  | 'clicks'
  | 'link_clicks'
  | 'conversations'
  | 'deep_conversations'
  | 'meta_orders'
  | 'engagements'
>

const SUMMED = [
  'revenue',
  'orders',
  'newCustomers',
  'websiteOrders',
  'staffOrders',
  'adSpend',
  'impressions',
  'clicks',
  'linkClicks',
  'conversations',
  'metaOrders',
] as const
type Sums = Record<(typeof SUMMED)[number], number>

function num(value: unknown): number {
  const n = Number(value ?? 0)
  return Number.isFinite(n) ? n : 0
}

// A ratio with nothing to divide by is unknown, not zero.
export function ratio(top: number, bottom: number): number | null {
  return bottom > 0 ? top / bottom : null
}

export function toAdDay(row: DailyMetric): AdDay {
  return {
    day: String(row.day).slice(0, 10),
    revenue: num(row.revenue),
    orders: num(row.orders),
    newCustomers: num(row.new_customers),
    websiteOrders: num(row.website_orders),
    staffOrders: num(row.staff_orders),
    adSpend: num(row.ad_spend),
    impressions: num(row.ad_impressions),
    clicks: num(row.ad_clicks),
    linkClicks: num(row.ad_link_clicks),
    conversations: num(row.ad_conversations),
    metaOrders: num(row.ad_meta_orders),
  }
}

export function daysInRange<T extends { day: string }>(rows: T[], from?: string, to?: string): T[] {
  return rows.filter((row) => isWithinRange(row.day, from, to))
}

function emptySums(): Sums {
  return Object.fromEntries(SUMMED.map((key) => [key, 0])) as Sums
}

function addInto(target: Sums, day: AdDay) {
  for (const key of SUMMED) target[key] += day[key]
}

export type AdTotals = Sums & {
  days: number
  revenuePerDollar: number | null
  costPerConversation: number | null
  costPerOrder: number | null
  costPerNewCustomer: number | null
  costPerThousandViews: number | null
  clickRate: number | null
}

export function adTotals(days: AdDay[]): AdTotals {
  const sums = emptySums()
  for (const day of days) addInto(sums, day)
  return {
    ...sums,
    days: days.length,
    revenuePerDollar: ratio(sums.revenue, sums.adSpend),
    costPerConversation: ratio(sums.adSpend, sums.conversations),
    costPerOrder: ratio(sums.adSpend, sums.orders),
    costPerNewCustomer: ratio(sums.adSpend, sums.newCustomers),
    costPerThousandViews: sums.impressions > 0 ? (sums.adSpend / sums.impressions) * 1000 : null,
    clickRate: sums.impressions > 0 ? (sums.clicks / sums.impressions) * 100 : null,
  }
}

export type TrendUnit = 'day' | 'week' | 'month'
export type Bucket = Sums & { start: string; dayCount: number }

// Weeks start on Monday. Dates are plain calendar days, handled in UTC so the
// viewer's time zone can't shift them.
export function weekStart(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  const sinceMonday = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - sinceMonday)
  return date.toISOString().slice(0, 10)
}

function bucketKey(day: string, unit: TrendUnit): string {
  if (unit === 'day') return day
  if (unit === 'week') return weekStart(day)
  return day.slice(0, 7)
}

export function buckets(days: AdDay[], unit: TrendUnit): Bucket[] {
  const byKey = new Map<string, Bucket>()
  for (const day of days) {
    const key = bucketKey(day.day, unit)
    let bucket = byKey.get(key)
    if (!bucket) {
      bucket = { ...emptySums(), start: key, dayCount: 0 }
      byKey.set(key, bucket)
    }
    addInto(bucket, day)
    bucket.dayCount += 1
  }
  return [...byKey.values()].sort((a, b) => a.start.localeCompare(b.start))
}

// Single days are noisy, and one ad account counts its days in Chicago time,
// so anything longer than about six weeks is shown by week.
export const DAILY_TREND_MAX_DAYS = 45

export function trendUnit(days: AdDay[]): TrendUnit {
  return days.length <= DAILY_TREND_MAX_DAYS ? 'day' : 'week'
}

export type SpendGroup = {
  key: 'none' | 'lower' | 'higher'
  label: string
  weeks: number
  avgSpend: number
  avgRevenue: number
  avgOrders: number
  avgConversations: number
  avgNewCustomers: number
  // The week after, since a boost seen on Sunday can bring an order on Monday.
  avgNextWeekRevenue: number | null
}

export type SpendComparison = { medianSpend: number | null; groups: SpendGroup[] }

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0
}

// Compares full weeks with no ads, lower spend and higher spend. Weeks with
// spend are split at their median, so the two groups are about the same size.
// It shows what happened alongside spend, not what spend caused.
export function spendComparison(weeks: Bucket[]): SpendComparison {
  const full = weeks.filter((week) => week.dayCount === 7)
  const medianSpend = median(full.filter((week) => week.adSpend > 0).map((week) => week.adSpend))
  const nextRevenue = new Map<string, number>()
  full.forEach((week) => {
    const next = new Date(`${week.start}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 7)
    const nextWeek = full.find((w) => w.start === next.toISOString().slice(0, 10))
    if (nextWeek) nextRevenue.set(week.start, nextWeek.revenue)
  })

  const groupOf = (week: Bucket): SpendGroup['key'] =>
    week.adSpend <= 0 ? 'none' : medianSpend !== null && week.adSpend > medianSpend ? 'higher' : 'lower'
  const labels: Record<SpendGroup['key'], string> = {
    none: 'No ads',
    lower: 'Lower spend',
    higher: 'Higher spend',
  }

  const groups = (['none', 'lower', 'higher'] as const).map((key) => {
    const members = full.filter((week) => groupOf(week) === key)
    const next = members.filter((week) => nextRevenue.has(week.start)).map((week) => nextRevenue.get(week.start)!)
    return {
      key,
      label: labels[key],
      weeks: members.length,
      avgSpend: average(members.map((week) => week.adSpend)),
      avgRevenue: average(members.map((week) => week.revenue)),
      avgOrders: average(members.map((week) => week.orders)),
      avgConversations: average(members.map((week) => week.conversations)),
      avgNewCustomers: average(members.map((week) => week.newCustomers)),
      avgNextWeekRevenue: next.length ? average(next) : null,
    }
  })
  return { medianSpend, groups: groups.filter((group) => group.weeks > 0) }
}

export type BoostSummary = {
  adId: string
  adAccountId: string
  name: string
  firstDay: string
  lastDay: string
  daysRunning: number
  spend: number
  impressions: number
  clicks: number
  conversations: number
  deepConversations: number
  metaOrders: number
  engagements: number
  costPerConversation: number | null
  clickRate: number | null
}

// Boosted posts are named after their caption, e.g. "Instagram post: Driven by…".
function boostName(name: string | null, adId: string): string {
  const cleaned = (name ?? '').replace(/^Instagram post:\s*/i, '').trim()
  return cleaned || `Ad ${adId}`
}

export function boostSummaries(rows: AdResultRow[]): BoostSummary[] {
  const byAd = new Map<string, BoostSummary>()
  for (const row of rows) {
    const day = String(row.day).slice(0, 10)
    let boost = byAd.get(row.ad_id)
    if (!boost) {
      boost = {
        adId: row.ad_id,
        adAccountId: row.ad_account_id,
        name: boostName(row.ad_name, row.ad_id),
        firstDay: day,
        lastDay: day,
        daysRunning: 0,
        spend: 0,
        impressions: 0,
        clicks: 0,
        conversations: 0,
        deepConversations: 0,
        metaOrders: 0,
        engagements: 0,
        costPerConversation: null,
        clickRate: null,
      }
      byAd.set(row.ad_id, boost)
    }
    if (row.ad_name && boost.name.startsWith('Ad ')) boost.name = boostName(row.ad_name, row.ad_id)
    if (day < boost.firstDay) boost.firstDay = day
    if (day > boost.lastDay) boost.lastDay = day
    const spend = num(row.spend)
    if (spend > 0) boost.daysRunning += 1
    boost.spend += spend
    boost.impressions += num(row.impressions)
    boost.clicks += num(row.clicks)
    boost.conversations += num(row.conversations)
    boost.deepConversations += num(row.deep_conversations)
    boost.metaOrders += num(row.meta_orders)
    boost.engagements += num(row.engagements)
  }
  return [...byAd.values()]
    .map((boost) => ({
      ...boost,
      costPerConversation: ratio(boost.spend, boost.conversations),
      clickRate: boost.impressions > 0 ? (boost.clicks / boost.impressions) * 100 : null,
    }))
    .sort((a, b) => b.spend - a.spend)
}
