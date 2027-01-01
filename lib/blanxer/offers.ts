import { unstable_cache } from 'next/cache'
import { lastDay, nepalDay } from '@/lib/nepalTime'
import { blanxerGet, exchangeBlanxerApiKey } from './client'

// Campaigns and discount codes, made in Blanxer and only read here. Nothing in
// this file changes the store.

export type OfferState = 'draft' | 'scheduled' | 'running' | 'paused' | 'ended' | 'cancelled'

export type BlanxerOffer = {
  id: string
  name: string
  kind: 'campaign' | 'code'
  state: OfferState
  // '20% off'. Null when it isn't a plain amount off.
  discount: string | null
  // Nepal days. Null when it has no start or no end.
  startsOn: string | null
  endsOn: string | null
  // Product names. Filled only for ended campaigns.
  products: string[]
  // Times used, as Blanxer counts them. Codes only.
  uses: number | null
}

// What is kept between page loads: the state is worked out on reading, since an
// offer can start or end meanwhile.
type SavedOffer = Omit<BlanxerOffer, 'state' | 'startsOn' | 'endsOn'> & { status: string; startsAt: string | null; endsAt: string | null }

export const OFFERS_MAX_AGE_MINUTES = 15
const TIMEOUT_MS = 8_000
// Ended campaigns whose products are read, newest first. Each takes a request.
const WITH_PRODUCTS = 10
const PRODUCTS_PER_PAGE = 200
const MAX_PRODUCT_PAGES = 5

type Raw = Record<string, unknown>
const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)
const rawList = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter(isRaw) : [])
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null)
const time = (value: unknown): string | null => {
  const at = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isNaN(at) ? null : new Date(at).toISOString()
}

function amountOff(type: unknown, value: unknown): string | null {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return null
  if (type === 'percentage' || type === 'percent') return `${amount}% off`
  if (type === 'fixed_price') return `All at Rs ${amount}`
  return type === 'fixed_amount' || type === 'amount' || type === 'fixed' ? `Rs ${amount} off` : null
}

export function readCampaign(raw: Raw): SavedOffer | null {
  const id = text(raw._id)
  if (!id) return null
  return {
    id, kind: 'campaign', name: text(raw.name) ?? 'Campaign', status: text(raw.status) ?? '', discount: amountOff(raw.discount_type, raw.discount_value),
    startsAt: time(raw.start_at), endsAt: time(raw.end_at), products: [], uses: null,
  }
}

export function readCode(raw: Raw): SavedOffer | null {
  const id = text(raw._id)
  // One made for named customers is left out: its title can hold their name.
  if (!id || (isRaw(raw.conditions) && raw.conditions.customers === 'specific')) return null
  const off = isRaw(raw.amount_off) ? raw.amount_off : {}
  const numbers = isRaw(raw.numbers) ? raw.numbers : {}
  return {
    id, kind: 'code', name: text(raw.code) ?? text(raw.title) ?? 'Offer', status: text(raw.status) ?? '',
    discount: raw.kind === 'free_delivery' ? 'Free delivery' : amountOff(off.value_type, off.value),
    startsAt: time(raw.starts_at), endsAt: time(raw.ends_at), products: [], uses: Number(numbers.uses ?? 0) || 0,
  }
}

// Blanxer keeps a code 'active' after its end, so the times decide.
export function offerState(offer: Pick<SavedOffer, 'status' | 'startsAt' | 'endsAt'>, now: Date): OfferState {
  if (offer.status === 'draft' || offer.status === 'paused' || offer.status === 'cancelled') return offer.status
  if (offer.status === 'completed' || (offer.endsAt && Date.parse(offer.endsAt) <= now.getTime())) return 'ended'
  return offer.startsAt && Date.parse(offer.startsAt) > now.getTime() ? 'scheduled' : 'running'
}

// A campaign's items name their product in one of a few places. No campaign
// existed when this was written, so each is tried.
export function productName(item: Raw): string | null {
  const product = [item.product, item.product_id].find(isRaw)
  return text(item.product_name) ?? text(product?.name) ?? text(item.name)
}

async function campaignProducts(token: string, storeId: string, id: string, signal: AbortSignal): Promise<string[]> {
  const names = new Set<string>()
  for (let page = 1; page <= MAX_PRODUCT_PAGES; page++) {
    const body = await blanxerGet(token, `/offer-campaign/${storeId}/${id}?page=${page}&limit=${PRODUCTS_PER_PAGE}`, signal)
    const items = rawList(isRaw(body) ? body.products : null)
    for (const item of items) {
      const name = productName(item)
      if (name) names.add(name)
    }
    if (items.length < PRODUCTS_PER_PAGE) break
  }
  return [...names]
}

const read = unstable_cache(
  async (): Promise<SavedOffer[]> => {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const { token, storeId } = await exchangeBlanxerApiKey(process.env.BLANXER_API_KEY!, signal)
    const [campaignBody, codeBody] = await Promise.all([blanxerGet(token, `/offer-campaign/${storeId}`, signal), blanxerGet(token, `/promotion/${storeId}`, signal)])
    // An answer of another shape must not read as "no offers".
    if (!isRaw(campaignBody) || !Array.isArray(campaignBody.campaigns) || !isRaw(codeBody) || !Array.isArray(codeBody.data)) throw new Error('Blanxer offers: unexpected response')
    const campaigns = rawList(campaignBody.campaigns).map(readCampaign).filter((offer) => offer !== null)
    const now = new Date()
    const ended = campaigns.filter((offer) => offerState(offer, now) === 'ended').sort((a, b) => (b.endsAt ?? '').localeCompare(a.endsAt ?? '')).slice(0, WITH_PRODUCTS)
    await Promise.all(ended.map(async (offer) => {
      // Without its products a campaign still shows, just with no comparison.
      offer.products = await campaignProducts(token, storeId, offer.id, signal).catch(() => [])
    }))
    return [...campaigns, ...rawList(codeBody.data).map(readCode).filter((offer) => offer !== null)]
  },
  // Change this when SavedOffer changes: saved copies outlive a deployment.
  ['blanxer-offers', 'v1'],
  { revalidate: OFFERS_MAX_AGE_MINUTES * 60 }
)

// Newest start first, without cancelled ones. Throws when Blanxer can't be
// read, which isn't kept. Call only after requireUser().
export async function loadOffers(now: Date): Promise<BlanxerOffer[]> {
  if (!process.env.BLANXER_API_KEY) throw new Error('BLANXER_API_KEY is not set')
  const saved = await read()
  return saved
    .map(({ status, startsAt, endsAt, ...offer }): BlanxerOffer => ({
      ...offer,
      state: offerState({ status, startsAt, endsAt }, now),
      startsOn: startsAt && nepalDay(startsAt),
      endsOn: endsAt && lastDay(endsAt),
    }))
    .filter((offer) => offer.state !== 'cancelled')
    .sort((a, b) => (b.startsOn ?? '').localeCompare(a.startsOn ?? '') || a.name.localeCompare(b.name))
}

// Null when Blanxer can't be read, for pages that work without it.
export async function tryLoadOffers(now: Date): Promise<BlanxerOffer[] | null> {
  return loadOffers(now).catch((error) => {
    console.error('Could not read offers from Blanxer:', (error as Error).message)
    return null
  })
}
