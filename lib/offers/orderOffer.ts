import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderItem } from '@/lib/types'
import { fetchAllRows } from '@/lib/supabase/fetchAllRows'
import { ACCESSORIES, CASE_DESIGNS, CASE_PERCENT, accessoryItems, makeCode, offerEnds, offerItems, orderPhones, soldBelowPrice, type OfferItem, type ListedProduct, type OfferTemplate, type ProductPage, type StockRow } from './offers'

// Migration 0027 can reach the database after the app does.
export const MISSING_TABLE = ['42P01', 'PGRST205']

export type EmailOffer = { code: string | null; endsAt: string; items: OfferItem[] }
export type OfferStock = { rows: StockRow[]; pages: ProductPage[]; belowPrice: string[] }

const PRICE_CHECK_DAYS = 90

export async function loadOfferStock(supabase: SupabaseClient, now: Date): Promise<OfferStock> {
  // Some names end with a space in Blanxer.
  const names = [...CASE_DESIGNS, ...ACCESSORIES].flatMap((name) => [name, `${name} `])
  const since = new Date(now.getTime() - PRICE_CHECK_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const [stock, products, orders] = await Promise.all([
    supabase.from('restock_suggestions').select('product_name, option_name, price, stock').in('product_name', names),
    supabase.from('raw_blanxer_products').select('name, payload').in('name', names),
    supabase.from('orders').select('parsed_items').gte('created_at', since).in('blanxer_status', ['Delivered', 'Delivery_Transit', 'Delivery_Warehouse', 'Dispatched', 'Processing']).order('created_at', { ascending: false }).limit(1000),
  ])
  const error = stock.error ?? products.error ?? orders.error
  if (error) throw new Error(`Couldn't read the stock to offer: ${error.message}`)
  const rows = stock.data as StockRow[]
  const sold = (orders.data as { parsed_items: OrderItem[] | null }[]).flatMap((order) => order.parsed_items ?? [])
  return {
    rows,
    belowPrice: soldBelowPrice(CASE_DESIGNS, rows, sold),
    pages: (products.data as { name: string; payload: { slug?: string; image_urls?: string[] } }[]).map(({ name, payload }) => ({ name, slug: payload.slug ?? null, image: payload.image_urls?.[0] ?? null })),
  }
}

export type ComboStock = { products: ListedProduct[]; rows: StockRow[] }

// Blanxer is read every 15 minutes. Older stock than this can't be promised.
const STOCK_MAX_AGE_MS = 6 * 60 * 60 * 1000

// Every product ever listed, for its first date, and today's stock of those on sale.
export async function loadComboStock(supabase: SupabaseClient, now: Date): Promise<ComboStock> {
  type Listing = { blanxer_product_id: string; name: string | null; fetched_at: string; slug: string | null; image: string | null; created_at: string | null; status: string | null; categories: string[] | null }
  const [listings, rows] = await Promise.all([
    fetchAllRows<Listing>(supabase, 'raw_blanxer_products', 'blanxer_product_id, name, fetched_at, slug:payload->>slug, image:payload->image_urls->>0, created_at:payload->>created_at, status:payload->>status, categories:payload->categories', 'blanxer_product_id', null),
    fetchAllRows<StockRow & { product_id: string }>(supabase, 'restock_suggestions', 'product_id, product_name, option_name, price, stock', 'variant_id', null),
  ])
  const lastRead = Math.max(...listings.map((row) => Date.parse(row.fetched_at)))
  if (now.getTime() - lastRead > STOCK_MAX_AGE_MS) throw new Error('The stock from Blanxer is hours old, so no case can be suggested')
  const onSale = new Set(listings.filter((row) => row.status === 'Active' && Date.parse(row.fetched_at) === lastRead).map((row) => row.blanxer_product_id))
  return {
    products: listings.map((row) => ({ name: row.name ?? '', slug: row.slug, image: row.image, listedAt: row.created_at, onSale: onSale.has(row.blanxer_product_id), categories: Array.isArray(row.categories) ? row.categories : [] })),
    rows: rows.filter((row) => onSale.has(row.product_id)),
  }
}

export function itemsToOffer(template: Exclude<OfferTemplate, 'eight_weeks'>, stock: OfferStock, items: OrderItem[]): OfferItem[] {
  const lines = items.map((item) => ({ name: item.name, variant: item.variant ?? null }))
  return template === 'delivered' ? offerItems(CASE_DESIGNS, CASE_PERCENT, stock.rows, stock.pages, orderPhones(lines)) : accessoryItems(stock.rows, stock.pages, lines)
}

// Takes an order's email for this run. Returns null when it was already taken.
// Customers who unsubscribed get the news about their order without the offer.
export async function claimOffer(supabase: SupabaseClient, template: OfferTemplate, order: { id: string; customerId: string }, items: OfferItem[], now: Date): Promise<EmailOffer | null> {
  const endsAt = offerEnds(template, now).toISOString()
  const code = template !== 'received' && items.length > 0 ? makeCode() : null
  const { data, error } = await supabase
    .from('order_offers')
    .upsert({ order_id: order.id, customer_id: order.customerId, template, code, expires_at: endsAt }, { onConflict: 'order_id,template', ignoreDuplicates: true })
    .select('id')
  if (error) throw new Error(`Couldn't save the offer: ${error.message}`)
  return data.length === 0 ? null : { code, endsAt, items }
}

// The offer for a Delivered email sent by hand: a new code, or the order's own
// code with its two weeks started again. Null when there is nothing to offer,
// the code was used, or the table isn't there yet.
export async function deliveredOffer(supabase: SupabaseClient, order: { id: string; customerId: string; items: OrderItem[] }, subscribed: boolean, now: Date): Promise<EmailOffer | null> {
  if (!subscribed) return null
  const items = itemsToOffer('delivered', await loadOfferStock(supabase, now), order.items)
  if (items.length === 0) return null
  const existing = await supabase.from('order_offers').select('id, code, used_at').eq('order_id', order.id).eq('template', 'delivered').maybeSingle()
  if (existing.error) {
    if (MISSING_TABLE.includes(existing.error.code)) return null
    throw new Error(`Couldn't read the offer: ${existing.error.message}`)
  }
  if (!existing.data) return claimOffer(supabase, 'delivered', order, items, now)
  if (existing.data.used_at) return null
  const code: string = existing.data.code ?? makeCode()
  const endsAt = offerEnds('delivered', now).toISOString()
  const { error } = await supabase.from('order_offers').update({ code, expires_at: endsAt }).eq('id', existing.data.id)
  if (error) throw new Error(`Couldn't save the offer: ${error.message}`)
  return { code, endsAt, items }
}
