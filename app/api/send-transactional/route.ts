import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { requireStaff } from '@/lib/auth/requireStaff'
import { sendEmail } from '@/lib/zoho/client'
import { renderTransactionalEmail } from '@/lib/zoho/templates'
import { hasUnsubscribed } from '@/lib/customers/unsubscribed'
import { deliveredOffer } from '@/lib/offers/orderOffer'
import { sendingPaused } from '@/lib/zoho/block'
import { isEmailedStatus } from '@/lib/orders/orderEmails'

export async function POST(request: NextRequest) {
  const user = await requireStaff(request)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { orderId, status } = (await request.json()) as { orderId: string; status: string }

  if (!isEmailedStatus(status)) {
    return NextResponse.json({ ok: false, error: `There is no email for "${status}"` }, { status: 400 })
  }

  const supabase = createServiceClient()
  const paused = await sendingPaused(supabase, new Date())
  if (paused) return NextResponse.json({ ok: false, error: paused }, { status: 409 })

  const { data: order, error } = await supabase
    .from('orders')
    .select('id, status, blanxer_order_number, parsed_items, total, address, customer_id, customers(name, email)')
    .eq('id', orderId)
    .single()
  if (error || !order) return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 })

  // Null status marks historical and non-Blanxer orders. The screens hide the
  // send buttons for these; this stops a direct request emailing old customers.
  if (order.status === null) {
    return NextResponse.json({ ok: false, error: 'This order is not part of the email workflow' }, { status: 409 })
  }
  // email_log needs a customer, and there is no one to email without one.
  if (!order.customer_id) {
    return NextResponse.json({ ok: false, error: 'This order has no customer to email' }, { status: 409 })
  }

  const customer = (order as unknown as { customers: { name: string | null; email: string | null } | null }).customers

  try {
    if (!customer?.email) throw new Error('Customer has no email on file')
    const offer = status === 'delivered'
      ? await deliveredOffer(supabase, { id: order.id, customerId: order.customer_id, items: (order.parsed_items ?? []) as never }, !(await hasUnsubscribed(supabase, customer.email)), new Date())
      : null
    const { subject, html } = renderTransactionalEmail(status, {
      blanxerOrderNumber: order.blanxer_order_number,
      items: (order.parsed_items ?? []) as never,
      total: order.total,
      customerName: customer?.name ?? null,
      address: order.address,
      customerId: order.customer_id,
      offer,
    })
    const result = await sendEmail(supabase, { to: customer.email, subject, htmlBody: html })
    await supabase.from('orders').update({ status, status_updated_at: new Date().toISOString() }).eq('id', orderId)
    await supabase.from('email_log').insert({
      order_id: orderId, customer_id: order.customer_id, type: 'transactional',
      template_used: status, status: 'sent', zoho_message_id: result.messageId,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    await supabase.from('email_log').insert({
      order_id: orderId, customer_id: order.customer_id, type: 'transactional',
      template_used: status, status: 'failed', error_message: (err as Error).message,
    })
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}
