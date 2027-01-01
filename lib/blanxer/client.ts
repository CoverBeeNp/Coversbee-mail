//
// Direct-HTTP client for Blanxer's order-read API. Blanxer has no
// webhook/push mechanism, so "sync" means polling these endpoints.
import type { BlanxerOrderListItem, BlanxerApiOrderDetail } from './types'

const BASE_URL = 'https://api.blanxer.com'

// Blanxer sits behind Cloudflare's bot-fingerprint challenge — plain HTTP
// clients without these headers get a 403 "error code: 1010" on every
// route, including this exchange call, not just the mutating ones.
const CF_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Origin: 'https://app.blanxer.com',
  Referer: 'https://app.blanxer.com/',
}

export async function exchangeBlanxerApiKey(apiKey: string, signal?: AbortSignal): Promise<{ token: string; storeId: string }> {
  const res = await fetch(`${BASE_URL}/api-key/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...CF_HEADERS },
    body: JSON.stringify({ api_key: apiKey }),
    signal,
  })
  if (!res.ok) throw new Error(`Blanxer API key exchange failed (${res.status})`)
  const body = await res.json()
  return { token: body.token as string, storeId: body.store._id as string }
}

// Any read-only endpoint of this store, as JSON.
export async function blanxerGet(token: string, path: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...CF_HEADERS }, signal })
  if (!res.ok) throw new Error(`Blanxer ${path.split('/')[1]} read failed (${res.status})`)
  return res.json()
}

export async function listBlanxerOrders(
  token: string,
  storeId: string,
  fromIso: string,
  toIso: string
): Promise<BlanxerOrderListItem[]> {
  const qs = new URLSearchParams({ from: fromIso, to: toIso })
  const res = await fetch(`${BASE_URL}/order/${storeId}?${qs}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...CF_HEADERS },
  })
  if (!res.ok) throw new Error(`Blanxer order list failed (${res.status})`)
  const body = await res.json()
  return (body.orders ?? []) as BlanxerOrderListItem[]
}

export async function getBlanxerOrderDetail(
  token: string,
  storeId: string,
  orderId: string
): Promise<BlanxerApiOrderDetail> {
  const res = await fetch(`${BASE_URL}/order/${storeId}/${orderId}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...CF_HEADERS },
  })
  if (!res.ok) throw new Error(`Blanxer order detail failed (${res.status})`)
  return (await res.json()) as BlanxerApiOrderDetail
}

// One product as Blanxer lists it: its variants (colour/phone model) carry the
// stock on hand in `quantity`. Saved whole in raw_blanxer_products.
export type BlanxerProduct = { _id: string; name?: string; variants?: unknown[] } & Record<string, unknown>

// Every product in the store with its stock per variant. Read-only.
export async function listBlanxerProducts(token: string, storeId: string): Promise<BlanxerProduct[]> {
  const res = await fetch(`${BASE_URL}/product/${storeId}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...CF_HEADERS },
  })
  if (!res.ok) throw new Error(`Blanxer product list failed (${res.status})`)
  const body = await res.json()
  if (!Array.isArray(body)) throw new Error('Blanxer product list: unexpected response')
  return (body as BlanxerProduct[]).filter((product) => typeof product?._id === 'string')
}
