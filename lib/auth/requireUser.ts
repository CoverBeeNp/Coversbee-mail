import { cache } from 'react'
import { createServerClient } from '@/lib/supabase/server'

// The signed-in staff member, or null. Asked once per page load however many
// parts of the page need it: each check is a round trip to Supabase. cache()
// lasts for one request only, so a login is never shared between people.
export const getCurrentUser = cache(async () => {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
})

// Login check for Server Functions and Server Components. Every exported
// function in a 'use server' file is reachable by direct POST, and proxy.ts
// only covers the paths it lists, so finance code must verify the session
// itself before using the service role.
export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) throw new Error('Unauthorized')
  return user
}
