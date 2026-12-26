/* eslint-disable @typescript-eslint/no-explicit-any -- mock supabase query builder */
import { describe, it, expect, vi } from 'vitest'
import { fetchAllRows } from './fetchAllRows'

function client(pages: { data: unknown[] | null; error: { message: string } | null }[]): any {
  const range = vi.fn()
  // Pages after the last one come back empty, as from PostgREST.
  range.mockResolvedValue({ data: [], error: null })
  pages.forEach((page) => range.mockResolvedValueOnce(page))
  const order = vi.fn()
  const builder: any = { order, range }
  order.mockReturnValue(builder)
  return { from: () => ({ select: () => builder }), order, range }
}

describe('fetchAllRows', () => {
  it('reads past the 1000 row page limit', async () => {
    const fullPage = Array.from({ length: 1000 }, (_, i) => ({ id: i }))
    const rows = await fetchAllRows(client([{ data: fullPage, error: null }, { data: [{ id: 1000 }], error: null }]), 'orders', 'id', 'id')
    expect(rows).toHaveLength(1001)
  })

  it('keeps every row, in order, across several rounds of pages', async () => {
    const all = Array.from({ length: 6500 }, (_, i) => ({ id: i }))
    const pages = Array.from({ length: 7 }, (_, p) => ({ data: all.slice(p * 1000, (p + 1) * 1000), error: null }))
    const rows = await fetchAllRows(client(pages), 'orders', 'id', 'id')
    expect(rows).toEqual(all)
  })

  it('asks once when everything fits on the first page', async () => {
    const one = client([{ data: [{ id: 1 }], error: null }])
    await fetchAllRows(one, 'orders', 'id', 'id')
    expect(one.range).toHaveBeenCalledTimes(1)
  })

  it('throws on a failed page instead of returning partial data', async () => {
    const fullPage = Array.from({ length: 1000 }, (_, i) => ({ id: i }))
    await expect(
      fetchAllRows(client([{ data: fullPage, error: null }, { data: null, error: { message: 'timeout' } }]), 'orders', 'id', 'id')
    ).rejects.toThrow('Failed to load orders: timeout')
  })

  it('orders by id as well unless told the order column is unique', async () => {
    const withId = client([{ data: [], error: null }])
    await fetchAllRows(withId, 'orders', 'id', 'created_at')
    expect(withId.order.mock.calls.map((c: any[]) => c[0])).toEqual(['created_at', 'id'])

    const unique = client([{ data: [], error: null }])
    await fetchAllRows(unique, 'daily_metrics', 'day', 'day', null)
    expect(unique.order.mock.calls.map((c: any[]) => c[0])).toEqual(['day'])
  })
})
