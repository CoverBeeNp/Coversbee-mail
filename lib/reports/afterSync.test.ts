import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SyncResult } from '@/lib/blanxer/sync'
import type { AdsSyncResult } from '@/lib/meta/syncAds'

const revalidateTag = vi.fn()
vi.mock('next/cache', () => ({ revalidateTag: (...args: unknown[]) => revalidateTag(...args) }))

import { expireAfterBlanxerSync, expireAfterMetaSync } from './afterSync'

const nothing: SyncResult = { listed: 9, imported: 0, updated: 0, remaining: 0, rawRemaining: 0, rawSaved: 0, products: 3, errors: [], complete: true }
const expired = () => revalidateTag.mock.calls.map((call) => call[0])

describe('saved reports after a sync', () => {
  beforeEach(() => revalidateTag.mockClear())

  it('keeps order reports when nothing changed, and drops stock', () => {
    expireAfterBlanxerSync(nothing)
    expect(expired()).toEqual(['reports:stock'])
  })

  it.each([{ imported: 1 }, { updated: 1 }, { rawSaved: 1 }, { errors: ['Order #1: failed'] }])('drops order reports after %o', (change) => {
    expireAfterBlanxerSync({ ...nothing, ...change })
    expect(expired()).toContain('reports:orders')
  })

  it('drops them at once, not after showing old figures', () => {
    expireAfterBlanxerSync(nothing)
    expect(revalidateTag).toHaveBeenCalledWith('reports:stock', { expire: 0 })
  })

  it('drops ad reports only when Meta was read', () => {
    expireAfterMetaSync({ status: 'skipped' } as AdsSyncResult)
    expect(expired()).toEqual([])
    expireAfterMetaSync({ status: 'synced' } as AdsSyncResult)
    expect(expired()).toEqual(['reports:ads'])
  })
})
