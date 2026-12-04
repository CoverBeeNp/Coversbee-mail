import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'

// The page is a Client Component, which can't export metadata, so the tab
// title (the order number) is looked up here with the staff member's session.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const supabase = await createServerClient()
  const { data } = await supabase.from('orders').select('blanxer_order_number').eq('id', id).maybeSingle()
  return { title: data?.blanxer_order_number ? `Order #${data.blanxer_order_number}` : 'Order' }
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
