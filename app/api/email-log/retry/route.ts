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

  const { emailLogId } = (await request.json()) as { emailLogId: string }
  const supabase = createServiceClient()

  const { data: logRow, error } = await supabase.from('email_log').select('*').eq('id', emailLogId).single()
  if (error || !logRow) return NextResponse.json({ ok: false, error: 'Log entry not found' }, { status: 404 })

  // Marketing emails stay as history here: campaigns were removed, and a
  // come-back email is sent again from Retain Customer.
  if (logRow.type === 'marketing') {
    return NextResponse.json({ ok: false, error: 'Marketing emails can\'t be retried from here' }, { status: 410 })
  }
  const template: string = logRow.template_used
  if (!isEmailedStatus(template)) {
    return NextResponse.json({ ok: false, error: 'The app no longer sends this email' }, { status: 410 })
  }
  const paused = await sendingPaused(supabase, new Date())
  if (paused) return NextResponse.json({ ok: false, error: paused }, { status: 409 })
  if (!logRow.order_id) {
    return NextResponse.json({ ok: false, error: 'Log entry has no associated order' }, { status: 400 })
  }

  const { data: order } = await supabase
    .from('orders')
    .select('id, blanxer_order_number, parsed_items, total, address, customer_id, customers(name, email)')
    .eq('id', logRow.order_id)
    .single()
  if (!order) return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 })
  // email_log needs a customer, and there is no one to email without one.
  if (!order.customer_id) {
    return NextResponse.json({ ok: false, error: 'This order has no customer to email' }, { status: 409 })
  }

  const customer = (order as unknown as { customers: { name: string | null; email: string | null } | null }).customers
  try {
    if (!customer?.email) throw new Error('Customer has no email on file')
    const offer = template === 'delivered'
      ? await deliveredOffer(supabase, { id: order.id, customerId: order.customer_id, items: (order.parsed_items ?? []) as never }, !(await hasUnsubscribed(supabase, customer.email)), new Date())
      : null
    const { subject, html } = renderTransactionalEmail(template, {
      blanxerOrderNumber: order.blanxer_order_number,
      items: (order.parsed_items ?? []) as never,
      total: order.total,
      customerName: customer?.name ?? null,
      address: order.address,
      customerId: order.customer_id,
      offer,
    })
    const result = await sendEmail(supabase, { to: customer.email, subject, htmlBody: html })
    await supabase.from('orders').update({ status: template, status_updated_at: new Date().toISOString() }).eq('id', order.id)
    await supabase.from('email_log').insert({
      order_id: order.id, customer_id: order.customer_id, type: 'transactional',
      template_used: logRow.template_used, status: 'sent', zoho_message_id: result.messageId,
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    await supabase.from('email_log').insert({
      order_id: order.id, customer_id: order.customer_id, type: 'transactional',
      template_used: logRow.template_used, status: 'failed', error_message: (err as Error).message,
    })
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 })
  }
}
