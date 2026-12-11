/* eslint-disable @typescript-eslint/no-explicit-any -- mock supabase query builder */
import { describe, it, expect, vi } from 'vitest'
import { fetchAllRows } from './fetchAllRows'

function client(pages: { data: unknown[] | null; error: { message: string } | null }[]): any {
  const range = vi.fn()
  pages.forEach((page) => range.mockResolvedValueOnce(page))
  const order = vi.fn()
  const builder: any = { order, range }
  order.mockReturnValue(builder)
  return { from: () => ({ select: () => builder }), order }
}

describe('fetchAllRows', () => {
  it('reads past the 1000 row page limit', async () => {
    const fullPage = Array.from({ length: 1000 }, (_, i) => ({ id: i }))
    const rows = await fetchAllRows(client([{ data: fullPage, error: null }, { data: [{ id: 1000 }], error: null }]), 'orders', 'id', 'id')
    expect(rows).toHaveLength(1001)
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
