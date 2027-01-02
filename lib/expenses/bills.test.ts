/* eslint-disable @typescript-eslint/no-explicit-any -- mock supabase for tests */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const EXPENSE = '11111111-1111-4111-8111-111111111111'
let buckets: string[]
let count: number
let arrived: { size: number } | null
let insertError: any
const inserted: any[] = []
const removed: string[] = []
const deleted: any[] = []
let deleteError: any

vi.mock('@/lib/auth/requireUser', () => ({ requireUser: async () => ({}) }))
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => (table === 'expenses' ? { maybeSingle: async () => ({ data: { id: EXPENSE }, error: null }) } : Promise.resolve({ count, error: null })) }),
      insert: async (row: any) => { inserted.push(row); return { error: insertError } },
      delete: () => ({ eq: (_: string, id: string) => ({ eq: (__: string, expense: string) => ({ select: async () => { deleted.push([id, expense]); return deleteError ? { data: null, error: deleteError } : { data: [{ path: 'old.pdf' }], error: null } } }) }) }),
    }),
    storage: {
      getBucket: async (name: string) => ({ error: buckets.includes(name) ? null : { message: 'Bucket not found' } }),
      createBucket: async (name: string, options: any) => { expect(options.public).toBe(false); buckets.push(name); return { error: null } },
      from: () => ({
        createSignedUploadUrl: async () => ({ data: { token: 't' }, error: null }),
        info: async () => (arrived ? { data: arrived, error: null } : { data: null, error: { message: 'not found' } }),
        remove: async (paths: string[]) => { removed.push(...paths); return { error: null } },
      }),
    },
  }),
}))

import { BILL_MAX_BYTES, billProblem } from './billFiles'
import { finishBill, startBill } from './bills'

beforeEach(() => {
  buckets = []
  count = 0
  arrived = { size: 900 }
  insertError = null
  inserted.length = 0
  removed.length = 0
  deleted.length = 0
  deleteError = null
})

it('takes PDFs and photos up to the limit', () => {
  expect(billProblem('a.pdf', 'application/pdf', BILL_MAX_BYTES)).toBeNull()
  expect(billProblem('a.pdf', 'application/pdf', BILL_MAX_BYTES + 1)).toMatch(/over 2 MB/)
  expect(billProblem('a.svg', 'image/svg+xml', 10)).toMatch(/can't be added/)
  expect(billProblem('a', 'constructor', 10)).toMatch(/can't be added/)
  expect(billProblem('a.png', 'image/png', 0)).toMatch(/empty/)
})

describe('adding a bill', () => {
  it('makes the private bucket once, and records the file with its real size', async () => {
    const place = await startBill(EXPENSE, 'bill.pdf', 'application/pdf', 100)
    if ('problem' in place) throw new Error(place.problem)
    expect(buckets).toEqual(['bills'])
    expect(place.path).toMatch(new RegExp(`^${EXPENSE}/.+\\.pdf$`))
    expect(await finishBill(EXPENSE, place.path, ' bill.pdf ')).toBeNull()
    expect(inserted).toEqual([{ expense_id: EXPENSE, path: place.path, name: 'bill.pdf', size_bytes: 900 }])
  })
  it('stops at the most bills for one expense', async () => {
    count = 10
    expect(await startBill(EXPENSE, 'bill.pdf', 'application/pdf', 100)).toEqual({ problem: expect.stringMatching(/up to 10/) })
  })
  it('records nothing when the file is missing or belongs to another expense', async () => {
    const path = `${EXPENSE}/22222222-2222-4222-8222-222222222222.pdf`
    expect(await finishBill('33333333-3333-4333-8333-333333333333', path, 'a')).toMatch(/Try again/)
    arrived = null
    expect(await finishBill(EXPENSE, path, 'a')).toMatch(/didn't arrive/)
    expect(inserted).toEqual([])
  })
  it('deletes a file that turns out to be over the limit', async () => {
    arrived = { size: BILL_MAX_BYTES + 1 }
    const path = `${EXPENSE}/22222222-2222-4222-8222-222222222222.pdf`
    expect(await finishBill(EXPENSE, path, 'a')).toMatch(/over 2 MB/)
    expect(removed).toEqual([path])
    expect(inserted).toEqual([])
  })
  it('replaces a bill only once the new one is saved, even on a full expense', async () => {
    count = 10
    expect(await startBill(EXPENSE, 'new.pdf', 'application/pdf', 100, true)).toHaveProperty('path')
    const path = `${EXPENSE}/22222222-2222-4222-8222-222222222222.pdf`
    arrived = null
    expect(await finishBill(EXPENSE, path, 'new.pdf', 'old-id')).toMatch(/didn't arrive/)
    arrived = { size: 900 }
    insertError = { message: 'no' }
    expect(await finishBill(EXPENSE, path, 'new.pdf', 'old-id')).toMatch(/Couldn't add/)
    expect(deleted).toEqual([])
    removed.length = 0
    insertError = null
    expect(await finishBill(EXPENSE, path, 'new.pdf', 'old-id')).toBeNull()
    expect(deleted).toEqual([['old-id', EXPENSE]])
    expect(removed).toEqual(['old.pdf'])
    deleteError = { message: 'no' }
    expect(await finishBill(EXPENSE, path, 'new.pdf', 'old-id')).toMatch(/new bill is saved/)
  })
  it('deletes the file when it cannot be recorded', async () => {
    insertError = { message: 'no' }
    const path = `${EXPENSE}/22222222-2222-4222-8222-222222222222.pdf`
    expect(await finishBill(EXPENSE, path, 'a')).toMatch(/Couldn't add/)
    expect(removed).toEqual([path])
  })
})
