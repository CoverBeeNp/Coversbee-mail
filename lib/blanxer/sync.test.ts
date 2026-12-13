/* eslint-disable @typescript-eslint/no-explicit-any -- mocks for tests */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const listMock = vi.fn()
const detailMock = vi.fn()
const saveOrderMock = vi.fn()
const fetchAllRowsMock = vi.fn()
const productsMock = vi.fn()
const cursorUpdates: any[] = []
const rawUpserts: any[][] = []
let storedOrders: any[] = []
let storedRaw: any[] | Error = []

vi.mock('@/lib/blanxer/client', () => ({
  exchangeBlanxerApiKey: async () => ({ token: 'tok', storeId: 'store' }),
  listBlanxerOrders: (...args: any[]) => listMock(...args),
  getBlanxerOrderDetail: (...args: any[]) => detailMock(...args),
}))
vi.mock('@/lib/blanxer/mapOrder', () => ({ mapBlanxerOrder: (detail: any) => ({ blanxerId: detail._id }) }))
vi.mock('@/lib/orders/saveOrder', () => ({ saveOrder: (...args: any[]) => saveOrderMock(...args) }))
vi.mock('@/lib/supabase/fetchAllRows', () => ({ fetchAllRows: (...args: any[]) => fetchAllRowsMock(...args) }))
vi.mock('@/lib/blanxer/products', () => ({ syncBlanxerProducts: (...args: any[]) => productsMock(...args) }))

import { syncFromBlanxer } from './sync'

const supabase: any = {
  from: () => ({
    update: (values: any) => ({ eq: async () => { cursorUpdates.push(values); return { error: null } } }),
    upsert: async (rows: any[]) => { rawUpserts.push(rows); return { error: null } },
  }),
}
const now = new Date('2026-10-31T12:00:00.000Z')
const T1 = '2026-10-01T00:00:00.000Z'
const T2 = '2026-10-02T00:00:00.000Z'

function order(id: string, updated_at: string, order_number = 1) {
  return { _id: id, order_number, created_at: T1, updated_at }
}

// Returns each order once, however many month windows are listed.
function listReturns(orders: any[]) {
  let served = false
  listMock.mockImplementation(async () => {
    if (served) return []
    served = true
    return orders
  })
}

describe('syncFromBlanxer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cursorUpdates.length = 0
    rawUpserts.length = 0
    storedOrders = []
    storedRaw = []
    listMock.mockReset()
    detailMock.mockImplementation(async (_t: string, _s: string, id: string) => ({ _id: id }))
    saveOrderMock.mockResolvedValue('updated')
    productsMock.mockResolvedValue(38)
    fetchAllRowsMock.mockImplementation(async (_s: any, table: string) => {
      if (table === 'orders') return storedOrders
      if (storedRaw instanceof Error) throw storedRaw
      return storedRaw
    })
  })

  // Every listed order already has an up-to-date raw copy.
  function rawUpToDate(orders: any[]) {
    storedRaw = orders.map((o) => ({ blanxer_id: o._id, blanxer_updated_at: o.updated_at }))
  }

  it('reads the whole history, not only recent orders', async () => {
    listReturns([])
    await syncFromBlanxer(supabase, 'key', { now })
    expect(listMock.mock.calls[0][2]).toBe('2025-01-01T00:00:00.000Z')
  })

  it('fetches details only for new and changed orders', async () => {
    const orders = [order('same', T1), order('changed', T2), order('new', T1)]
    listReturns(orders)
    rawUpToDate(orders)
    storedOrders = [
      { blanxer_id: 'same', blanxer_updated_at: '2026-10-01T00:00:00+00:00' },
      { blanxer_id: 'changed', blanxer_updated_at: T1 },
    ]
    saveOrderMock.mockImplementation(async (_s: any, o: any) => (o.blanxerId === 'new' ? 'inserted' : 'updated'))
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(detailMock.mock.calls.map((c) => c[2]).sort()).toEqual(['changed', 'new'])
    expect(result).toMatchObject({ listed: 3, imported: 1, updated: 1, remaining: 0, rawRemaining: 0, complete: true })
  })

  it('treats an order never read as changed', async () => {
    listReturns([order('a', T1)])
    rawUpToDate([order('a', T1)])
    storedOrders = [{ blanxer_id: 'a', blanxer_updated_at: null }]
    await syncFromBlanxer(supabase, 'key', { now })
    expect(detailMock).toHaveBeenCalledOnce()
  })

  it('handles new orders before updates', async () => {
    listReturns([order('known', T2), order('new', T1)])
    storedOrders = [{ blanxer_id: 'known', blanxer_updated_at: T1 }]
    await syncFromBlanxer(supabase, 'key', { now })
    expect(saveOrderMock.mock.calls[0][1].blanxerId).toBe('new')
  })

  it('stops at the deadline, reports what is left and leaves the sync time alone', async () => {
    listReturns(Array.from({ length: 7 }, (_, i) => order(`o${i}`, T1, i)))
    const result = await syncFromBlanxer(supabase, 'key', { now, deadline: Date.now() - 1 })
    expect(result).toMatchObject({ updated: 0, remaining: 7, rawRemaining: 0, complete: false })
    expect(cursorUpdates).toEqual([])
  })

  it('reports a failed order, carries on, and does not call the sync complete', async () => {
    listReturns([order('bad', T1, 1), order('good', T1, 2)])
    detailMock.mockImplementation(async (_t: string, _s: string, id: string) => {
      if (id === 'bad') throw new Error('Blanxer order detail failed (500)')
      return { _id: id }
    })
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(result.updated).toBe(1)
    expect(result.errors).toEqual(['Order #1: Blanxer order detail failed (500)'])
    expect(result.complete).toBe(false)
    expect(cursorUpdates).toEqual([])
  })

  it('does not call the sync complete when a month could not be listed', async () => {
    listMock.mockRejectedValueOnce(new Error('Blanxer order list failed (500)')).mockResolvedValue([])
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(result.complete).toBe(false)
    expect(result.errors).toHaveLength(1)
  })

  it('keeps a full copy of every changed order it fetches', async () => {
    listReturns([order('new', T1, 7)])
    await syncFromBlanxer(supabase, 'key', { now })
    expect(rawUpserts).toHaveLength(1)
    expect(rawUpserts[0][0]).toMatchObject({
      blanxer_id: 'new',
      order_number: '7',
      list_created_at: T1,
      blanxer_updated_at: T1,
      payload: { _id: 'new' },
    })
  })

  it('fills missing copies of unchanged orders without saving the orders again', async () => {
    const orders = [order('a', T1), order('b', T1)]
    listReturns(orders)
    storedOrders = orders.map((o) => ({ blanxer_id: o._id, blanxer_updated_at: T1 }))
    storedRaw = [{ blanxer_id: 'a', blanxer_updated_at: T1 }]
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(saveOrderMock).not.toHaveBeenCalled()
    expect(detailMock.mock.calls.map((c) => c[2])).toEqual(['b'])
    expect(rawUpserts.flat().map((r) => r.blanxer_id)).toEqual(['b'])
    expect(result).toMatchObject({ rawRemaining: 0, complete: true })
  })

  it('refreshes a copy older than the listed order', async () => {
    listReturns([order('a', T2)])
    storedOrders = [{ blanxer_id: 'a', blanxer_updated_at: T2 }]
    storedRaw = [{ blanxer_id: 'a', blanxer_updated_at: T1 }]
    await syncFromBlanxer(supabase, 'key', { now })
    expect(saveOrderMock).not.toHaveBeenCalled()
    expect(rawUpserts.flat().map((r) => r.blanxer_id)).toEqual(['a'])
  })

  it('reports copies left at the deadline', async () => {
    const orders = Array.from({ length: 3 }, (_, i) => order(`o${i}`, T1, i))
    listReturns(orders)
    storedOrders = orders.map((o) => ({ blanxer_id: o._id, blanxer_updated_at: T1 }))
    const result = await syncFromBlanxer(supabase, 'key', { now, deadline: Date.now() - 1 })
    expect(result).toMatchObject({ remaining: 0, rawRemaining: 3 })
    expect(detailMock).not.toHaveBeenCalled()
  })

  it('does not hold back the order sync when a copy fails', async () => {
    const orders = [order('a', T1, 1)]
    listReturns(orders)
    storedOrders = [{ blanxer_id: 'a', blanxer_updated_at: T1 }]
    detailMock.mockRejectedValue(new Error('Blanxer order detail failed (500)'))
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(result.complete).toBe(true)
    expect(result.errors).toEqual(['Raw copy of order #1: Blanxer order detail failed (500)'])
  })

  it('still syncs orders when the raw table cannot be read', async () => {
    listReturns([order('new', T1)])
    storedRaw = new Error('Failed to load raw_blanxer_orders: relation does not exist')
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(saveOrderMock).toHaveBeenCalledOnce()
    expect(rawUpserts).toEqual([])
    expect(result.errors).toEqual(['Failed to load raw_blanxer_orders: relation does not exist'])
    expect(result.complete).toBe(false)
  })

  it('records the sync time after a clean run', async () => {
    listReturns([])
    await syncFromBlanxer(supabase, 'key', { now })
    expect(cursorUpdates).toEqual([{ last_synced_at: now.toISOString() }])
  })

  it('reads product stock on every sync', async () => {
    listReturns([])
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(productsMock).toHaveBeenCalledWith(supabase, 'tok', 'store', now)
    expect(result.products).toBe(38)
  })

  it('reports a failed stock read without failing the order sync', async () => {
    listReturns([])
    productsMock.mockRejectedValueOnce(new Error('Blanxer product list failed (500)'))
    const result = await syncFromBlanxer(supabase, 'key', { now })
    expect(result.products).toBe(0)
    expect(result.errors).toContain('Product stock: Blanxer product list failed (500)')
  })
})
