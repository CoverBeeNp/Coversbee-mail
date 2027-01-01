import { Suspense } from 'react'
import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { nepalToday } from '@/lib/nepalTime'
import { HEALTH_DAYS, emailHealth, type HealthLog, type HealthOrder } from '@/lib/email/health'
import { BLOCK_MINUTES, pausedUntil } from '@/lib/zoho/block'
import { COMEBACK_DAILY_LIMIT, COMEBACK_GAP_DAYS } from '@/lib/customers/comebackText'
import { formatCount, formatNepalTime, formatPercent } from '@/lib/format'
import { PageNotes } from '../PageNotes'
import { StatTile } from '../StatTile'
import { ACCESSORY_PERCENT, CASE_DESIGNS, CASE_PERCENT, COMBO_ACCESSORY, COMBO_PERCENT, NEW_CASE_DAYS, comboCases, offerEnds, type OfferTemplate } from '@/lib/offers/offers'
import { itemsToOffer, loadComboStock, loadOfferStock, type ComboStock, type OfferStock } from '@/lib/offers/orderOffer'
import { MAX_PER_DAY, MAX_PER_HOUR } from '@/lib/email/automaticEmails'
import { COMEBACK_WEEKS, LATE_DAYS } from '@/lib/email/eightWeeks'
import { renderEightWeeksEmail, renderReceivedEmail, renderTransactionalEmail } from '@/lib/zoho/templates'
import { AutomaticEmails, type AutomaticEmail } from './AutomaticEmails'
import { EmailList } from './EmailList'

export const metadata: Metadata = { title: 'Email log' }

export const dynamic = 'force-dynamic'

type OrderRow = { id: string; status: string | null; blanxer_status: string | null; customers: { email: string | null } | null }

// Blanxer is read every 15 minutes (migration 0028).
const LATE_AFTER_MS = 60 * 60 * 1000

function currentTime(): Date {
  return new Date()
}

export default async function EmailLogPage() {
  await requireUser()
  const now = currentTime()
  const since = new Date(now.getTime() - HEALTH_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const service = createServiceClient()
  const [log, orders, system, automatic, lastSync, stock, comboStock] = await Promise.all([
    fetchAllRows<HealthLog>(service, 'email_log', 'order_id, type, template_used, status, sent_at, error_message', 'sent_at', 'id', since),
    fetchAllRows<OrderRow>(service, 'orders', 'id, status, blanxer_status, customers(email)', 'created_at', 'id', since),
    service.from('system_status').select('zoho_connected, last_error').eq('id', true).single(),
    service.from('automatic_emails').select('template, on_since'),
    service.from('blanxer_sync_state').select('last_synced_at').eq('id', true).maybeSingle(),
    // Only for the sample emails, so a problem here must not hide the log.
    loadOfferStock(service, now).catch((): OfferStock => ({ rows: [], pages: [], belowPrice: [] })),
    loadComboStock(service, now).catch((): ComboStock => ({ products: [], rows: [] })),
  ])
  const health = emailHealth(log, orders.flatMap((order): HealthOrder[] => (order.status ? [{ id: order.id, status: order.status, blanxer_status: order.blanxer_status, hasEmail: Boolean(order.customers?.email) }] : [])))
  const today = nepalToday(now)
  const sentToday = log.filter((row) => row.status === 'sent' && nepalToday(new Date(row.sent_at)) === today).length
  const until = pausedUntil(log.filter((row) => row.status === 'failed'), now)
  const finished = health.told + health.waiting + health.noAddress
  const onSince = (template: OfferTemplate) => automatic.data?.find((row) => row.template === template)?.on_since ?? null
  // The real emails for a made-up order, with today's stock.
  const items = [{ name: 'Silicon', color: 'Black', variant: 'iPhone 15', unitPrice: 799, qty: 1, lineTotal: 799 }]
  const combo = comboCases(comboStock.products, comboStock.rows, items, ['iPhone 15'], now)
  const sample = (template: OfferTemplate) => {
    if (template === 'eight_weeks') {
      return renderEightWeeksEmail({ customerName: 'Asha', customerId: null, offer: { code: 'BEE-SAMPLE', endsAt: offerEnds(template, now).toISOString(), items: combo.items }, isNew: combo.isNew, accessory: combo.accessory })
    }
    const offer = { code: template === 'delivered' ? 'BEE-SAMPLE' : null, endsAt: offerEnds(template, now).toISOString(), items: itemsToOffer(template, stock, items) }
    const order = { blanxerOrderNumber: '1234', items, total: 899, customerName: 'Asha', address: 'Baneshwor, Kathmandu', offer }
    return template === 'received' ? renderReceivedEmail(order, now) : renderTransactionalEmail('delivered', order)
  }
  const emails: AutomaticEmail[] = [
    { template: 'received', label: 'Order received', when: `When a new order with an email address arrives, with ${ACCESSORY_PERCENT}% off accessories until midnight`, onSince: onSince('received'), ...sample('received') },
    { template: 'delivered', label: 'Delivered', when: `When Blanxer says delivered, with a ${CASE_PERCENT}% code for ${CASE_DESIGNS.join(' or ')}${stock.belowPrice.length > 0 ? `. Most recent ${stock.belowPrice.join(' and ')} orders were at a lower sale price, so check that no sale beats the code` : ''}`, onSince: onSince('delivered'), ...sample('delivered') },
    { template: 'eight_weeks', label: `After ${COMEBACK_WEEKS} weeks`, when: `${COMEBACK_WEEKS} weeks after a customer's last order, with cases in stock for their phone, the ones added in the last ${NEW_CASE_DAYS} days if any fit, and a ${COMBO_PERCENT}% code for a case with a ${COMBO_ACCESSORY}${combo.items.length === 0 ? `. None can go out until a case and the ${COMBO_ACCESSORY} are in stock` : ''}`, onSince: onSince('eight_weeks'), ...sample('eight_weeks') },
  ]
  const lastRead = lastSync.data?.last_synced_at ?? null
  const connected = system.data?.zoho_connected !== false

  return (
    <div className="page space-y-6">
      <div>
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-bold text-ink">Email log</h1>
          <PageNotes
            notes={[
              `The figures at the top cover the last ${HEALTH_DAYS} days.`,
              'The app can send the three emails below by itself. Turning one on only covers orders from then on, and each order gets it once.',
              `After ${COMEBACK_WEEKS} weeks goes to a subscribed customer whose last order was delivered and who hasn't ordered since. If it can't go out that day, it is tried for ${LATE_DAYS} more days.`,
              'The Cancelled email is always sent by hand from the order. Returned orders get none.',
              `Customers who unsubscribed get the order news without the discount, and no email after ${COMEBACK_WEEKS} weeks.`,
              'After 9 PM, the accessory offer runs until midnight the next day.',
              'Not told: open Orders and choose Email not sent to email those with an address. For the rest, ask for an email when taking the order.',
              'A failed email stays under To fix until the same email goes out for that order.',
              `Zoho gives no fixed number of emails a day, but it blocks a mailbox that sends many at once. So the app sends by itself only while fewer than ${MAX_PER_HOUR} have gone out in the last hour and ${MAX_PER_DAY} in the last 24, counting yours. The rest wait and go out later. After a block it waits ${BLOCK_MINUTES} minutes, then carries on.`,
              `Come-back emails, by hand from Retain Customer or after ${COMEBACK_WEEKS} weeks, are limited to ${COMEBACK_DAILY_LIMIT} a day together for the same reason. One customer gets at most one in ${COMEBACK_GAP_DAYS} days.`,
            ]}
          />
        </div>
        <p className="mt-1 text-sm text-muted">Whether customers are hearing from you, and every email sent.</p>
      </div>

      {!connected && <p role="alert" className="alert-error">Zoho isn&apos;t connected, so no email can go out. {system.data?.last_error}</p>}
      {until && <p role="alert" className="alert-error">Zoho has paused this mailbox for sending too much at once. The app sends again after {formatNepalTime(until.toISOString())}.</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Sending" value={!connected ? 'Not connected' : until ? 'Paused' : 'Working'} tone={!connected || until ? 'negative' : 'positive'} note={`${formatCount(sentToday)} sent today, ${formatCount(health.sent)} in ${HEALTH_DAYS} days`} />
        <StatTile label="Customers told" value={finished > 0 ? formatPercent((health.told / finished) * 100) : '—'} note={`${formatCount(health.told)} of ${formatCount(finished)} finished orders`} />
        <StatTile label="Not told" value={formatCount(health.waiting + health.noAddress)} note={`${formatCount(health.waiting)} have an email address, ${formatCount(health.noAddress)} don't`} />
        <StatTile label="Failed" value={formatCount(health.failed)} note={health.reasons.length > 0 ? health.reasons.map((r) => `${r.reason}: ${formatCount(r.count)}`).join('. ') : 'None'} />
      </div>

      <AutomaticEmails emails={emails} note={lastRead === null ? 'Sent soon after each read of Blanxer.' : now.getTime() - Date.parse(lastRead) > LATE_AFTER_MS ? `Blanxer is being read late, so these emails will be late too. Last read ${formatNepalTime(lastRead)}.` : `Sent soon after each read of Blanxer. Last read ${formatNepalTime(lastRead)}.`} />

      <Suspense>
        <EmailList />
      </Suspense>
    </div>
  )
}
