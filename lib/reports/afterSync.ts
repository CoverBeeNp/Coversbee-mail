import type { SyncResult } from '@/lib/blanxer/sync'
import type { AdsSyncResult } from '@/lib/meta/syncAds'
import { expireReports } from './cacheTags'

// Drops saved report data after a sync, only where something changed. Most
// syncs find no changed orders, and pages then stay instant. Errors count as a
// change, since part of the work may have been saved.
export function expireAfterBlanxerSync(result: SyncResult): void {
  // Stock is read again on every sync.
  expireReports('stock')
  if (result.imported + result.updated + result.rawSaved > 0 || result.errors.length > 0) expireReports('orders')
}

// Boosts are matched to designs from what has sold, so this runs even when
// Meta sent no new rows.
export function expireAfterMetaSync(result: AdsSyncResult): void {
  if (result.status === 'synced') expireReports('ads')
}
