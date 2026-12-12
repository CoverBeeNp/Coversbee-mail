import { describe, it, expect } from 'vitest'
import {
  adTotals,
  boostSummaries,
  buckets,
  daysInRange,
  ratio,
  spendComparison,
  toAdDay,
  trendUnit,
  weekStart,
  type AdDay,
  type AdResultRow,
} from './adInsights'
import type { DailyMetric } from '@/lib/metrics/dailyMetrics'

function day(date: string, values: Partial<AdDay> = {}): AdDay {
  return {
    day: date,
    revenue: 0,
    orders: 0,
    newCustomers: 0,
    websiteOrders: 0,
    staffOrders: 0,
    adSpend: 0,
    impressions: 0,
    clicks: 0,
    linkClicks: 0,
    conversations: 0,
    metaOrders: 0,
    ...values,
  }
}

// Seven days starting on a Monday, with the week's totals on its first day.
function week(monday: string, values: Partial<AdDay>): AdDay[] {
  const start = new Date(`${monday}T00:00:00Z`)
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start)
    date.setUTCDate(start.getUTCDate() + i)
    return day(date.toISOString().slice(0, 10), i === 0 ? values : {})
  })
}

describe('toAdDay', () => {
  it('reads numbers sent as strings and treats missing ones as zero', () => {
    const row = { day: '2026-12-01', revenue: '1500.5', orders: 2, ad_spend: '3.25', ad_conversations: null } as unknown as DailyMetric
    expect(toAdDay(row)).toMatchObject({ day: '2026-12-01', revenue: 1500.5, orders: 2, adSpend: 3.25, conversations: 0, staffOrders: 0 })
  })
})

describe('ratio', () => {
  it('is unknown when there is nothing to divide by', () => {
    expect(ratio(5, 0)).toBeNull()
    expect(ratio(6, 3)).toBe(2)
  })
})

describe('daysInRange', () => {
  it('keeps days within both ends, inclusive', () => {
    const rows = [day('2026-11-30'), day('2026-12-01'), day('2026-12-05'), day('2026-12-06')]
    expect(daysInRange(rows, '2026-12-01', '2026-12-05').map((r) => r.day)).toEqual(['2026-12-01', '2026-12-05'])
  })
})

describe('adTotals', () => {
  it('sums the days and works out the ratios', () => {
    const totals = adTotals([
      day('2026-12-01', { revenue: 6000, orders: 3, newCustomers: 2, adSpend: 4, impressions: 2000, clicks: 40, conversations: 8 }),
      day('2026-12-02', { revenue: 2000, orders: 1, adSpend: 2, impressions: 1000, clicks: 20, conversations: 4 }),
    ])
    expect(totals).toMatchObject({ days: 2, revenue: 8000, orders: 4, adSpend: 6, conversations: 12 })
    expect(totals.revenuePerDollar).toBeCloseTo(1333.33, 2)
    expect(totals.costPerConversation).toBe(0.5)
    expect(totals.costPerOrder).toBe(1.5)
    expect(totals.costPerNewCustomer).toBe(3)
    expect(totals.costPerThousandViews).toBe(2)
    expect(totals.clickRate).toBe(2)
  })

  it('leaves ratios unknown with no ad spend or views', () => {
    const totals = adTotals([day('2026-12-01', { revenue: 1000, orders: 1 })])
    expect(totals.revenuePerDollar).toBeNull()
    expect(totals.costPerThousandViews).toBeNull()
    expect(totals.clickRate).toBeNull()
  })
})

describe('weekStart', () => {
  it('gives the Monday of the week', () => {
    expect(weekStart('2026-12-07')).toBe('2026-12-07') // Monday
    expect(weekStart('2026-12-13')).toBe('2026-12-07') // Sunday
    expect(weekStart('2026-12-01')).toBe('2026-11-30') // across a month end
  })
})

describe('buckets', () => {
  const days = [
    day('2026-11-29', { revenue: 100, adSpend: 1 }),
    day('2026-11-30', { revenue: 200, adSpend: 2 }),
    day('2026-12-01', { revenue: 300 }),
  ]

  it('groups by week from Monday and counts the days in each', () => {
    expect(buckets(days, 'week').map((b) => [b.start, b.revenue, b.adSpend, b.dayCount])).toEqual([
      ['2026-11-23', 100, 1, 1],
      ['2026-11-30', 500, 2, 2],
    ])
  })

  it('groups by month and by day', () => {
    expect(buckets(days, 'month').map((b) => [b.start, b.revenue])).toEqual([
      ['2026-11', 300],
      ['2026-12', 300],
    ])
    expect(buckets(days, 'day')).toHaveLength(3)
  })
})

describe('trendUnit', () => {
  it('shows short ranges by day and long ones by week', () => {
    expect(trendUnit(Array.from({ length: 45 }, () => day('2026-12-01')))).toBe('day')
    expect(trendUnit(Array.from({ length: 46 }, () => day('2026-12-01')))).toBe('week')
  })
})

describe('spendComparison', () => {
  it('splits full weeks into no ads, lower and higher spend, and averages each', () => {
    const days = [
      ...week('2026-11-02', { revenue: 10000, orders: 5 }),
      ...week('2026-11-09', { revenue: 20000, orders: 8, adSpend: 10, conversations: 100 }),
      ...week('2026-11-16', { revenue: 30000, orders: 12, adSpend: 20, conversations: 150 }),
      ...week('2026-11-23', { revenue: 40000, orders: 15, adSpend: 40, conversations: 300 }),
      ...week('2026-11-30', { revenue: 50000, orders: 20, adSpend: 60, conversations: 400 }),
      // A part week is left out.
      day('2026-12-07', { revenue: 99999, adSpend: 99 }),
    ]
    const { medianSpend, groups } = spendComparison(buckets(days, 'week'))
    expect(medianSpend).toBe(30)
    expect(groups.map((g) => [g.key, g.weeks, g.avgSpend, g.avgRevenue])).toEqual([
      ['none', 1, 0, 10000],
      ['lower', 2, 15, 25000],
      ['higher', 2, 50, 45000],
    ])
    // Week after 11-09 is 11-16 (30000); after 11-16 is 11-23 (40000).
    expect(groups[1].avgNextWeekRevenue).toBe(35000)
    // The week after 11-30 is not a full week, so only 11-23 counts.
    expect(groups[2].avgNextWeekRevenue).toBe(50000)
  })

  it('leaves out groups with no weeks', () => {
    const { medianSpend, groups } = spendComparison(buckets(week('2026-11-02', { revenue: 100 }), 'week'))
    expect(medianSpend).toBeNull()
    expect(groups.map((g) => g.key)).toEqual(['none'])
  })
})

describe('boostSummaries', () => {
  function row(values: Partial<AdResultRow>): AdResultRow {
    return {
      day: '2026-12-01',
      ad_account_id: '502',
      ad_id: 'a1',
      ad_name: 'Instagram post: Driven by Porsche',
      spend: '0',
      impressions: '0',
      clicks: '0',
      link_clicks: '0',
      conversations: '0',
      deep_conversations: '0',
      meta_orders: '0',
      engagements: '0',
      ...values,
    }
  }

  it('adds up each boost across its days, biggest spend first', () => {
    const boosts = boostSummaries([
      row({ day: '2026-12-02', spend: '2', impressions: '1000', clicks: '30', conversations: '5', meta_orders: '1' }),
      row({ day: '2026-12-01', spend: '3', impressions: '1000', clicks: '10', conversations: '5' }),
      // Results can arrive after the money is spent.
      row({ day: '2026-12-04', conversations: '2' }),
      row({ ad_id: 'b2', ad_name: null, spend: '1.5' }),
    ])
    expect(boosts.map((b) => b.adId)).toEqual(['a1', 'b2'])
    expect(boosts[0]).toMatchObject({
      name: 'Driven by Porsche',
      firstDay: '2026-12-01',
      lastDay: '2026-12-04',
      daysRunning: 2,
      spend: 5,
      conversations: 12,
      metaOrders: 1,
      clickRate: 2,
    })
    expect(boosts[0].costPerConversation).toBeCloseTo(0.4167, 4)
    expect(boosts[1].name).toBe('Ad b2')
    expect(boosts[1].costPerConversation).toBeNull()
  })
})
