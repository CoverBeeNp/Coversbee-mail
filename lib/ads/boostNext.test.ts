import { describe, expect, it } from 'vitest'
import type { LineFact } from '@/lib/reports/cachedReports'
import { toRestockRow } from '@/lib/restock/restock'
import type { AdResultRow } from './adInsights'
import { boostIdeas, MIN_SOLD, MIN_STOCK } from './boostNext'
import type { AudienceRow } from './audience'
import type { AdDesign } from './loadAds'

const today = '2026-12-30'
const stock = (product_name: string, left: number, option_name = 'Black/iPhone 15', units_90 = 1) => toRestockRow({ product_id: product_name, variant_id: product_name + option_name, product_name, option_name, stock: left, units_90 })
const sale = (product_name: string, over: Partial<LineFact> = {}) => ({ product_name, is_revenue: true, order_day: '2026-12-20', qty: MIN_SOLD, line_total: 500 * MIN_SOLD, line_cost: 200 * MIN_SOLD, ...over }) as LineFact
const ad = (ad_id: string, day: string, spend = 5, conversations = 50) => ({ ad_id, day, spend, conversations }) as AdResultRow
const names = (ad_id: string, product_name: string | null): AdDesign => ({ ad_id, caption: null, product_name, matched_by: product_name ? 'caption' : 'none' })
const ideas = (over: Partial<Parameters<typeof boostIdeas>[0]>) => boostIdeas({ lines: [], stock: [], ads: [], adDesigns: [], audience: [], today, ...over })

describe('boostIdeas', () => {
  it('ranks designs that can be boosted by profit on each one', () => {
    const list = ideas({
      stock: [stock('Plain Case', 20), stock('Fancy Case', 20), stock('Rare Case', 20)],
      lines: [sale('Plain'), sale('FANCY case', { line_total: 900 * MIN_SOLD }), sale('Rare Case', { qty: 1, line_total: 2000, line_cost: 100 })],
    })
    expect(list.map((idea) => [idea.name, idea.profitEach, idea.whyNot])).toEqual([['Fancy Case', 700, null], ['Plain Case', 300, null], ['Rare Case', 1900, 'few_sales']])
  })

  it('counts only real sales of the last 90 days, and profit only where the cost is known', () => {
    const [idea] = ideas({
      stock: [stock('Plain Case', 20)],
      lines: [sale('Plain Case'), sale('Plain Case', { line_cost: null, qty: 3 }), sale('Plain Case', { is_revenue: false }), sale('Plain Case', { order_day: '2026-10-01' }), sale('Plain Case', { order_day: '2026-10-02', qty: 1, line_total: 500, line_cost: 200 })],
    })
    expect(idea).toMatchObject({ sold: MIN_SOLD + 4, profitEach: 300 })
  })

  it('says why a design is left for now', () => {
    const list = ideas({
      stock: [stock('Low Case', MIN_STOCK - 1), stock('Low Case', -4, 'Red/iPhone 14'), stock('Uncosted Case', 20), stock('Loss Case', 20), stock('Recent Case', 20), stock('Rested Case', 20), stock('Dear Case', 20)],
      lines: ['Low Case', 'Recent Case', 'Rested Case', 'Dear Case'].map((name) => sale(name)).concat(sale('Uncosted Case', { line_cost: null }), sale('Loss Case', { line_total: 100 })),
      ads: [ad('a', '2026-12-17'), ad('b', '2026-12-16'), ad('c', '2026-11-01', 30), ad('d', '2026-11-01', 5, 500)],
      adDesigns: [names('a', 'Recent Case'), names('b', 'Rested'), names('c', 'Dear Case'), names('d', null)],
    })
    expect(Object.fromEntries(list.map((idea) => [idea.name, idea.whyNot]))).toEqual({ 'Low Case': 'low_stock', 'Uncosted Case': 'no_cost', 'Loss Case': 'no_profit', 'Recent Case': 'boosted_lately', 'Rested Case': null, 'Dear Case': 'costly' })
    expect(list[0]).toMatchObject({ name: 'Rested Case', lastBoosted: '2026-12-16', costPerConversation: 0.1 })
  })

  it('does not call a design costly on a few conversations', () => {
    const [idea] = ideas({ stock: [stock('Plain Case', 20)], lines: [sale('Plain Case')], ads: [ad('a', '2026-11-01', 5, 2), ad('b', '2026-11-01', 5, 500)], adDesigns: [names('a', 'Plain Case')] })
    expect(idea).toMatchObject({ whyNot: null, costPerConversation: 2.5 })
  })

  it('targets who responded to the design before, or to every boost when it has too few', () => {
    const heard = (product_name: string | null, gender: string, spend: number, conversations: number) => ({ day: '2026-11-01', product_name, gender, age: '18-24', spend, conversations }) as AudienceRow
    const input = {
      stock: [stock('Known Case', 20), stock('New Case', 20)],
      audience: [heard('Known', 'male', 2, 40), heard('Known', 'female', 4, 20), heard('New Case', 'male', 1, 3), heard(null, 'female', 1, 60)],
    }
    const target = (name: string, list = ideas(input)) => list.find((idea) => idea.name === name)!.target
    expect(target('Known Case')).toEqual({ gender: 'male', ages: '18–24', cheaperBy: 0.75, from: 'design' })
    expect(target('New Case')).toEqual({ gender: null, ages: '18–24', cheaperBy: null, from: 'all' })
    expect(target('New Case', ideas({ ...input, audience: [] }))).toBeNull()
  })

  it('names the phones that sell and are in stock, and leaves out what fits no phone', () => {
    const list = ideas({
      stock: [stock('Plain Case', 0, 'Black/iPhone 16', 30), stock('Plain Case', 6, 'Black/iPhone 17/18 Pro', 9), stock('Plain Case', 6, 'Red/iPhone 13', 4), stock('Plain Case', 6, 'Red/iPhone 11', 0), stock('Strap', 50, 'Black')],
      lines: [sale('Strap')],
    })
    expect(list.map((idea) => idea.name)).toEqual(['Plain Case'])
    expect(list[0]).toMatchObject({ stock: 18, phones: ['iPhone 17 Pro', 'iPhone 18 Pro'] })
  })
})
