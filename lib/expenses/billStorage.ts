import type { SupabaseClient } from '@supabase/supabase-js'

// A private storage bucket: files open only through app/api/bills.
export const BILLS_BUCKET = 'bills'

// A file left behind only takes up space, so a failure here undoes nothing.
export async function deleteBillFiles(supabase: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(BILLS_BUCKET).remove(paths)
  if (error) console.error('A removed bill is still in storage:', error.message)
}
