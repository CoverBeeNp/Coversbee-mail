import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }))

import { loadOffers, offerState, productName, readCode, tryLoadOffers } from './offers'

const now = new Date('2027-02-10T06:00:00Z')
const fetchMock = vi.fn()
const answers: Record<string, unknown> = {}

beforeEach(() => {
  for (const key of Object.keys(answers)) delete answers[key]
  Object.assign(answers, { '/api-key/check': { token: 't', store: { _id: 's' } }, '/offer-campaign/s': { campaigns: [] }, '/promotion/s': { success: true, data: [] } })
  fetchMock.mockReset().mockImplementation(async (url: string) => {
    const body = answers[new URL(url).pathname]
    return { ok: body !== undefined, status: body === undefined ? 500 : 200, json: async () => body }
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('BLANXER_API_KEY', 'k')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('loadOffers', () => {
  it('reads campaigns and codes in Nepal days, and products of ended campaigns', async () => {
    answers['/offer-campaign/s'] = { campaigns: [
      { _id: 'c1', name: 'Winter', discount_type: 'percentage', discount_value: 25, status: 'completed', start_at: '2027-01-09T18:15:00Z', end_at: '2027-01-20T18:15:00Z' },
      { _id: 'c2', name: 'Valentine', discount_type: 'fixed_amount', discount_value: 100, status: 'scheduled', start_at: '2027-02-11T18:15:00Z', end_at: '2027-02-14T18:15:00Z' },
      { _id: 'c3', name: 'Dropped', status: 'cancelled' },
    ] }
    answers['/offer-campaign/s/c1'] = { products: [{ product_name: 'Kitty' }, { product: { name: 'Carbon' } }, { product_name: 'Kitty' }] }
    answers['/promotion/s'] = { data: [{ _id: 'p1', title: 'Welcome', code: 'HI10', kind: 'amount_off', status: 'active', amount_off: { value_type: 'percent', value: 10 }, numbers: { uses: 4 } }] }
    expect(await loadOffers(now)).toEqual([
      { id: 'c2', kind: 'campaign', name: 'Valentine', state: 'scheduled', discount: 'Rs 100 off', startsOn: '2027-02-12', endsOn: '2027-02-14', products: [], uses: null },
      { id: 'c1', kind: 'campaign', name: 'Winter', state: 'ended', discount: '25% off', startsOn: '2027-01-10', endsOn: '2027-01-20', products: ['Kitty', 'Carbon'], uses: null },
      { id: 'p1', kind: 'code', name: 'HI10', state: 'running', discount: '10% off', startsOn: null, endsOn: null, products: [], uses: 4 },
    ])
    // Reading only: the one POST is the key exchange.
    expect(fetchMock.mock.calls.filter(([, init]) => init.method).map(([url]) => new URL(url).pathname)).toEqual(['/api-key/check'])
  })

  it('throws when Blanxer fails or answers oddly, and tryLoadOffers gives null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    delete answers['/promotion/s']
    await expect(loadOffers(now)).rejects.toThrow('500')
    answers['/promotion/s'] = { message: 'hello' }
    await expect(loadOffers(now)).rejects.toThrow('unexpected')
    expect(await tryLoadOffers(now)).toBeNull()
  })
})

describe('offerState', () => {
  it.each([
    ['active', null, '2027-02-10T05:59:00Z', 'ended'],
    ['active', null, null, 'running'],
    ['active', '2027-02-11T00:00:00Z', null, 'scheduled'],
    ['scheduled', '2027-02-09T00:00:00Z', '2027-02-11T00:00:00Z', 'running'],
    ['completed', null, null, 'ended'],
    ['paused', null, '2027-01-01T00:00:00Z', 'paused'],
  ])('%s from %s to %s is %s', (status, startsAt, endsAt, state) => expect(offerState({ status, startsAt, endsAt }, now)).toBe(state))
})

it('leaves out codes made for named customers', () => {
  expect(readCode({ _id: 'x', title: 'For someone', conditions: { customers: 'specific' } })).toBeNull()
})

it('finds a product name wherever Blanxer puts it', () => {
  expect([productName({ product_id: { name: 'A' } }), productName({ name: 'B' }), productName({ product_id: 'id' })]).toEqual(['A', 'B', null])
})
