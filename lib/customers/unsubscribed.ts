import type { SupabaseClient } from '@supabase/supabase-js'

// Whether anyone with this address has unsubscribed. One person can be saved as
// two customers, and unsubscribing from either must stop offers to the address.
export async function hasUnsubscribed(supabase: SupabaseClient, email: string): Promise<boolean> {
  const exact = email.trim().replace(/[\\%_]/g, '\\$&')
  const { data, error } = await supabase.from('customers').select('id').ilike('email', exact).eq('subscribed_to_marketing', false).limit(1)
  if (error) throw new Error(`Couldn't check who has unsubscribed: ${error.message}`)
  return data.length > 0
}
