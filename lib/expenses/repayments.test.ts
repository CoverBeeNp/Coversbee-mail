import { beforeEach, describe, expect, it, vi } from 'vitest'

let result: { data: unknown; error: { code: string; message: string } | null }
const upsert = vi.fn(async () => result)
const deleteEq = vi.fn(async () => result)
vi.mock('@/lib/auth/requireUser', () => ({ requireUser: async () => ({}) }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({ from: () => ({ select: async () => result, upsert, delete: () => ({ eq: deleteEq }) }) }),
}))

import { listRepayments, saveRepayment } from './repayments'

const missing = { data: null, error: { code: 'PGRST205', message: 'no table' } }

beforeEach(() => {
  vi.clearAllMocks()
  result = { data: null, error: null }
})

describe('repayments', () => {
  it('saves owed, paid back and neither', async () => {
    expect(await saveRepayment('e1', true, null)).toBeNull()
    expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ expense_id: 'e1', paid_on: null }))
    await saveRepayment('e1', true, '2026-12-20')
    expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ paid_on: '2026-12-20' }))
    expect(upsert).toHaveBeenLastCalledWith(expect.not.objectContaining({ repay_to: null }))
    await saveRepayment('e1', true, null, 'Asha')
    expect(upsert).toHaveBeenLastCalledWith(expect.objectContaining({ repay_to: 'Asha' }))
    await saveRepayment('e1', false, null)
    expect(deleteEq).toHaveBeenCalledWith('expense_id', 'e1')
  })
  it('refuses a day that is not a date', async () => {
    expect(await saveRepayment('e1', true, '2026-13-45')).toMatch(/Pick the day/)
    expect(upsert).not.toHaveBeenCalled()
  })
  it('works before the migration has run', async () => {
    result = missing
    expect(await listRepayments()).toEqual([])
    expect(await saveRepayment('e1', false, null)).toBeNull()
    expect(await saveRepayment('e1', true, null)).toMatch(/can't be saved yet/)
  })
})
