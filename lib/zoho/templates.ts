import { itemVariantLabel, type OrderItem } from '@/lib/types'
import type { EmailedStatus } from '@/lib/orders/orderEmails'
import { formatDate } from '@/lib/format'
import { lastDay, nepalToday } from '@/lib/nepalTime'
import { ACCESSORY_PERCENT, CASES_PER_CODE, CASE_PERCENT, COMBO_ACCESSORY, COMBO_PERCENT, DAMAGE_DAYS, type OfferItem } from '@/lib/offers/offers'
import type { EmailOffer } from '@/lib/offers/orderOffer'

const CUSTOMER_CARE_EMAIL = 'info@coversbee.com.np'
const SHOP_URL = 'https://coversbee.com.np'
const INSTAGRAM_URL = 'https://www.instagram.com/coversbee.nepal'
const GOOGLE_REVIEW_URL = 'https://g.page/r/CeedE59zZPfHEAI/review'

// Customer-supplied values (name, address, item name/variant) come from the
// Blanxer order, which ultimately originates from customer-entered
// checkout data — escape before interpolating into HTML so a name like
// `<a href="...">` can't render as a live link, and `&`/`<` in a product
// name or address can't mangle the markup, in a DKIM-signed email from
// info@coversbee.com.np.
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// The app's public URL, used for the logo and unsubscribe links in every email.
function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
}

// Builds a real unsubscribe link instead of a mailto — visiting it lands on
// a confirmation page (app/unsubscribe/page.tsx) that only mutates
// subscribed_to_marketing on an explicit POST, never on the GET page load
// itself, since some corporate email scanners pre-fetch links and a
// GET-that-mutates would silently unsubscribe people. Falls back to a plain
// link when there is no specific customer.
function unsubscribeUrl(customerId?: string): string {
  const base = appBaseUrl()
  return customerId ? `${base}/unsubscribe?customer=${encodeURIComponent(customerId)}` : `${base}/unsubscribe`
}

function shell(bodyHtml: string, customerId?: string): string {
  return `
  <div style="font-family: -apple-system, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; background:#fafaf8;">
    <div style="background:#0a0a0a; padding:20px; text-align:center;">
      <img src="${appBaseUrl()}/logo.png" alt="CoversBee" width="40" height="39" style="display:block; margin:0 auto 8px; border:0;" />
      <span style="color:#fbb336; font-size:18px; font-weight:700; letter-spacing:0.02em;">CoversBee</span>
    </div>
    <div style="background:#ffffff; padding:24px; color:#0a0a0a; line-height:1.5;">${bodyHtml}</div>
    <div style="padding:16px; font-size:12px; color:#746f63; text-align:center;">
      You get this email because you gave CoversBee your address with an order.<br>
      Don&rsquo;t want offers from us? <a href="${unsubscribeUrl(customerId)}" style="color:#8a5a00; font-weight:700;">Unsubscribe</a>. You&rsquo;ll still get news about your orders.
    </div>
  </div>`
}

function itemLabel(item: OrderItem): string {
  const variant = itemVariantLabel(item)
  return variant ? ` (${escapeHtml(variant)})` : ''
}

function itemsHtml(items: OrderItem[]): string {
  return `<ul style="padding-left:20px; margin:8px 0;">${items
    .map((i) => `<li>${escapeHtml(i.name)}${itemLabel(i)} x ${i.qty} @ Rs ${i.unitPrice}</li>`)
    .join('')}</ul>`
}

type TransactionalOrder = {
  blanxerOrderNumber: string | null
  items: OrderItem[]
  total: number | null
  customerName: string | null
  address?: string | null
  customerId?: string | null
  offer?: EmailOffer | null
}

function orderNumberText(order: TransactionalOrder): string {
  return order.blanxerOrderNumber ?? ''
}

function customerNameText(order: TransactionalOrder): string {
  return order.customerName ? escapeHtml(order.customerName) : 'there'
}

function addressText(order: TransactionalOrder): string {
  return order.address ? escapeHtml(order.address) : 'Not provided'
}

function button(url: string, label: string): string {
  return `<p style="text-align:center; margin:20px 0;">
      <a href="${escapeHtml(url)}" style="display:inline-block; background:#fbb336; color:#0a0a0a; padding:10px 20px; border-radius:999px; font-weight:700; text-decoration:none;">${label}</a>
    </p>`
}

function heading(text: string): string {
  return `<h2 style="font-size:18px; line-height:1.3; margin:28px 0 8px;">${text}</h2>`
}

function listText(words: string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
}

// Image addresses in Blanxer can hold spaces, and only https ones are used.
function imageUrl(raw: string | null): string | null {
  if (!raw || !URL.canParse(raw)) return null
  const url = new URL(raw)
  return url.protocol === 'https:' ? escapeHtml(url.href) : null
}

// "iPhone 16 Pro, iPhone 15" as "iPhone 15 and 16 models".
function phoneRange(phones: string[]): string {
  const numbers = [...new Set(phones.flatMap((phone) => phone.match(/^iPhone (\d+)/)?.[1] ?? []))].sort((a, b) => Number(a) - Number(b))
  return numbers.length > 0 ? `iPhone ${listText(numbers)} models` : listText(phones.slice(0, 4))
}

function offerRow(item: OfferItem): string {
  const url = item.slug ? `${SHOP_URL}/product/${encodeURIComponent(item.slug)}` : SHOP_URL
  const image = imageUrl(item.image)
  const colours = item.colours.length > 0 ? ` in ${escapeHtml(listText(item.colours))}` : ''
  const stock = item.otherPhones.length > 0
    ? `In stock for ${escapeHtml(phoneRange(item.otherPhones))}`
    : `In stock${item.phone ? ` for your ${escapeHtml(item.phone)}` : ''}${colours}`
  return `<tr>
      <td width="84" style="padding:10px 12px 10px 0; vertical-align:top;">${image ? `<a href="${escapeHtml(url)}"><img src="${image}" alt="${escapeHtml(item.name)}" width="72" height="72" style="display:block; border:0; border-radius:8px; object-fit:cover;" /></a>` : ''}</td>
      <td style="padding:10px 0; vertical-align:top;">
        <a href="${escapeHtml(url)}" style="color:#0a0a0a; font-weight:700;">${escapeHtml(item.name)}</a><br>
        <strong>Rs ${item.offerPrice}</strong> <span style="color:#746f63; text-decoration:line-through;">Rs ${item.price}</span><br>
        <span style="color:#746f63; font-size:14px;">${stock}${item.note ? `<br>${escapeHtml(item.note)}` : ''}</span>
      </td>
    </tr>`
}

function offerTable(items: OfferItem[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${items.map(offerRow).join('')}</table>`
}

const instagram = `<a href="${INSTAGRAM_URL}">Instagram (@coversbee.nepal)</a>`

const damagePromise = `<strong>${DAMAGE_DAYS}-day damage replacement:</strong> if your item arrives damaged, message us on ${instagram} within ${DAMAGE_DAYS} days of delivery with your order number and a photo of the damage, and we&rsquo;ll replace it. You pay the delivery to send it back to us, and we pay the delivery of the replacement to you.`

function codeBox(offer: EmailOffer, covers: string): string {
  return `<div style="margin:16px 0; padding:16px; background:#fff6e3; border:2px dashed #fbb336; border-radius:12px; text-align:center;">
      <span style="font-size:14px;">Your personal code, for ${covers} only</span><br>
      <strong style="font-size:26px; letter-spacing:0.06em;">${escapeHtml(offer.code ?? '')}</strong><br>
      <span style="font-size:14px;">Use it by 11:59 PM on ${formatDate(lastDay(offer.endsAt))}, Nepal time</span>
    </div>`
}

// Says exactly what the code covers, so nobody expects it on anything else.
function caseOffer(offer: EmailOffer): string {
  const names = listText(offer.items.map((item) => escapeHtml(item.name)))
  return `
    ${heading(`${CASE_PERCENT}% off the ${names}`)}
    <p>${offer.items.some((item) => item.phone)
      ? 'A second case means you can change your phone&rsquo;s look whenever you like, and always have a spare.'
      : 'Know someone who needs a case? You can use this for a gift.'} As a thank you for your order:</p>
    ${offerTable(offer.items)}
    <p><strong>This ${CASE_PERCENT}% off is only for the ${names} shown above. It does not apply to any other product on our website or Instagram.</strong></p>
    ${codeBox(offer, `the ${names}`)}
    <p><strong>To use it:</strong> take a screenshot of the code above and message it to us on ${instagram} with your phone model and the colour you want. We&rsquo;ll check the code and place the order with you there.</p>
    <p style="font-size:14px; margin-bottom:4px;"><strong>Good to know</strong></p>
    <ul style="font-size:14px; padding-left:20px; margin:0;">
      <li>The code is good once, for up to ${CASES_PER_CODE} cases in one order.</li>
      <li>The prices crossed out are our regular prices. If a case is on sale for less when you message us, you pay the lower price instead.</li>
      <li>If the order this email is about is returned, the code is cancelled.</li>
      <li>It works only through Instagram, not at checkout on the website.</li>
      <li>It can&rsquo;t be used together with another offer, on an order already placed, or exchanged for cash.</li>
      <li>Delivery for the new order is charged as usual.</li>
      <li>Colours and phone models depend on what is in stock when you message us.</li>
      <li>If the case you receive is damaged or isn&rsquo;t what you ordered, you have the same rights as at full price.</li>
    </ul>`
}

function renderDelivered(order: TransactionalOrder): { subject: string; html: string } {
  const offer = order.offer?.code && order.offer.items.length > 0 ? order.offer : null
  const subject = offer ? `Your order has arrived, and ${CASE_PERCENT}% off the ${listText(offer.items.map((item) => item.name))}` : `Your Order Has Been Delivered!`
  const html = shell(`
    <p>Hi ${customerNameText(order)},</p>
    <p>Your order #${orderNumberText(order)} has been delivered. Thank you for choosing CoversBee!</p>
    ${order.items.length > 0 ? itemsHtml(order.items) : ''}
    <p><strong>Delivered to:</strong> ${addressText(order)}</p>
    <p>${damagePromise}</p>
    <p>If anything else isn&rsquo;t right, message us on ${instagram} and we&rsquo;ll sort it out.</p>
    ${offer ? caseOffer(offer) : ''}
    ${heading('How did we do?')}
    <p>A quick review helps other customers find CoversBee&rsquo;s products and services:</p>
    ${button(GOOGLE_REVIEW_URL, 'Leave us a review')}
    <p>You&rsquo;ll also receive a text message from us asking you to review the product. Replying to that text helps other customers too, so we&rsquo;d appreciate a moment of your time there as well.</p>
    <p>Best,<br>CoversBee</p>
  `, order.customerId ?? undefined)
  return { subject, html }
}

// Sent by the app when an order arrives from Blanxer. Staff never send it by
// hand, since its offer ends when the order leaves.
export function renderReceivedEmail(order: TransactionalOrder, now: Date): { subject: string; html: string } {
  const offer = order.offer && order.offer.items.length > 0 ? order.offer : null
  // The date is written out, because the email may be read a day later.
  const until = offer ? `11:59 PM ${lastDay(offer.endsAt) === nepalToday(now) ? 'today' : 'tomorrow'}, ${formatDate(lastDay(offer.endsAt))} (Nepal time)` : ''
  const subject = `We have your order #${orderNumberText(order)}`
  const html = shell(`
    <p>Hi ${customerNameText(order)},</p>
    <p>Thank you for your order! We have it and are getting it ready.</p>
    <p><strong>Order #${orderNumberText(order)}</strong></p>
    ${itemsHtml(order.items)}
    <p><strong>Total, with delivery:</strong> Rs ${order.total ?? ''}<br><strong>Delivering to:</strong> ${addressText(order)}</p>
    <p>If anything here is wrong, message us on ${instagram} soon so we can fix it before it leaves.</p>
    <p>${damagePromise}</p>
    ${offer ? `
    ${heading('Add something, with no extra delivery charge')}
    <p>These accessories are ${ACCESSORY_PERCENT}% off for you, and they travel in the same parcel, so <strong>delivery costs nothing more</strong>:</p>
    ${offerTable(offer.items)}
    <p><strong>Add one by ${until}, or before your order leaves us, whichever comes first.</strong></p>
    <p><strong>To add one:</strong> message us on ${instagram} with your order number, #${orderNumberText(order)}, and what you want. It&rsquo;s added once we confirm it with you there, and your total goes up by its price only.</p>
    <p style="color:#746f63; font-size:14px;">The ${ACCESSORY_PERCENT}% off is only for the accessories shown above, when added to this order. It depends on what is in stock when you message us, and can&rsquo;t be used together with another offer.</p>` : ''}
    <p>Best,<br>CoversBee</p>
  `, order.customerId ?? undefined)
  return { subject, html }
}

function renderCancelled(order: TransactionalOrder): { subject: string; html: string } {
  const orderNumber = orderNumberText(order)
  const subject = `Your Order Has Been Cancelled - #${orderNumber}`
  const html = shell(`
    <p>Hi ${customerNameText(order)},</p>
    <p>We&rsquo;re writing to let you know that your order #${orderNumber} has been cancelled.</p>
    <p><strong>Order Details:</strong></p>
    ${itemsHtml(order.items)}
    <p><strong>Total Price:</strong> Rs ${order.total ?? ''}</p>
    <p>If any payment was made for this order, it will be refunded in full. If you did not request this cancellation or have any questions, please write to our customer care at <a href="mailto:${CUSTOMER_CARE_EMAIL}">${CUSTOMER_CARE_EMAIL}</a> and we&rsquo;ll be happy to help.</p>
    <p>We hope to serve you again soon.</p>
    <p>Best,<br>CoversBee</p>
  `, order.customerId ?? undefined)
  return { subject, html }
}

const RENDERERS: Record<EmailedStatus, (order: TransactionalOrder) => { subject: string; html: string }> = {
  delivered: renderDelivered,
  cancelled: renderCancelled,
}

export function renderTransactionalEmail(status: EmailedStatus, order: TransactionalOrder): { subject: string; html: string } {
  return RENDERERS[status](order)
}

// Sent by the app 8 weeks after a customer's last order. Calls the cases new
// only when they are.
export function renderEightWeeksEmail({ customerName, customerId, offer, isNew, accessory }: { customerName: string | null; customerId: string | null; offer: EmailOffer; isNew: boolean; accessory: OfferItem | null }): { subject: string; html: string } {
  const pair = `a case and a ${COMBO_ACCESSORY} bought together`
  const many = offer.items.length > 1
  const phone = offer.items.find((item) => item.phone)?.phone
  const forPhone = phone ? ` for your ${escapeHtml(phone)}` : ''
  const accessoryUrl = accessory?.slug ? `${SHOP_URL}/product/${encodeURIComponent(accessory.slug)}` : SHOP_URL
  const html = shell(`
    <p>Hi ${customerName ? escapeHtml(customerName) : 'there'},</p>
    <p>Thank you for ordering from CoversBee about two months ago. We hope it is serving you well.</p>
    <p>${isNew ? `We have added ${many ? 'new cases' : 'a new case'}${forPhone} lately, and you` : 'You'} can have <strong>${COMBO_PERCENT}% off when you buy any case together with a ${COMBO_ACCESSORY}</strong>.</p>
    ${heading(isNew ? `New${forPhone || ' at CoversBee'}` : many ? `Cases${forPhone || ' we have in stock'}` : `A case${forPhone || ' we have in stock'}`)}
    <p style="color:#746f63; font-size:14px; margin:0;">Each price is for the case and one <a href="${escapeHtml(accessoryUrl)}" style="color:#8a5a00; font-weight:700;">${COMBO_ACCESSORY}</a> together${accessory && accessory.colours.length > 0 ? `. The ${COMBO_ACCESSORY} is in stock in ${escapeHtml(listText(accessory.colours))}` : ''}.</p>
    ${offerTable(offer.items)}
    ${button(SHOP_URL, 'See all our cases')}
    ${codeBox(offer, pair)}
    <p><strong>To use it:</strong> take a screenshot of the code above and message it to us on ${instagram} with your phone model, the case you want and its colour. We&rsquo;ll check the code and place the order with you there.</p>
    <p style="font-size:14px; margin-bottom:4px;"><strong>Good to know</strong></p>
    <ul style="font-size:14px; padding-left:20px; margin:0;">
      <li>The code is good once, for one case of any design and one ${COMBO_ACCESSORY} in the same order. It gives nothing off either one alone.</li>
      <li>The prices crossed out are our regular prices for the two. If they are on sale for less when you message us, you pay the lower price instead.</li>
      <li>Nothing else shown in a product photo is included.</li>
      <li>It works only through Instagram, not at checkout on the website.</li>
      <li>It can&rsquo;t be used together with another offer, on an order already placed, or exchanged for cash.</li>
      <li>Delivery is charged as usual.</li>
      <li>Colours and phone models depend on what is in stock when you message us.</li>
      <li>${damagePromise}</li>
    </ul>
    <p>Best,<br>CoversBee</p>
  `, customerId ?? undefined)
  return { subject: isNew ? `New cases at CoversBee, and ${COMBO_PERCENT}% off with a ${COMBO_ACCESSORY}` : `${COMBO_PERCENT}% off a case with a ${COMBO_ACCESSORY}`, html }
}

// A message staff wrote to one past customer. Blank lines start a paragraph.
export function renderComebackEmail({ customerName, message, customerId }: { customerName: string | null; message: string; customerId: string }): string {
  const paragraphs = message
    .split(/\n\s*\n/)
    .map((text) => `<p>${escapeHtml(text.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('')
  return shell(`
    <p>Hi ${customerName ? escapeHtml(customerName) : 'there'},</p>
    ${paragraphs}
    <p style="text-align:center; margin:20px 0;">
      <a href="${SHOP_URL}" style="display:inline-block; background:#fbb336; color:#0a0a0a; padding:10px 20px; border-radius:999px; font-weight:700; text-decoration:none;">See our cases</a>
    </p>
    <p>Best,<br>CoversBee</p>
  `, customerId)
}
