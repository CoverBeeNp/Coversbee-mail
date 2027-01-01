'use server'

import { createServiceClient } from '@/lib/supabase/server'
import { requireUser } from '@/lib/auth/requireUser'
import { formatDate } from '@/lib/format'
import { lastDay } from '@/lib/nepalTime'
import { OFFER_TEMPLATES, isCodeCancelled, type OfferTemplate } from './offers'
import { MISSING_TABLE } from './orderOffer'

const NOT_READY = "This can't be saved yet: the database is missing the automatic emails update."

// Both return what went wrong, or null.
export async function setAutomaticEmail(template: string, on: boolean): Promise<string | null> {
  await requireUser()
  if (!OFFER_TEMPLATES.includes(template as OfferTemplate)) return 'Pick an email.'
  const { error } = await createServiceClient().from('automatic_emails').upsert({ template, on_since: on === true ? new Date().toISOString() : null })
  if (!error) return null
  // 23514: the table doesn't know this email yet (migration 0031).
  return [...MISSING_TABLE, '23514'].includes(error.code) ? NOT_READY : `Couldn't save: ${error.message}`
}

export async function setCodeUsed(offerId: string, used: boolean): Promise<string | null> {
  await requireUser()
  if (typeof offerId !== 'string') return 'Pick a code.'
  const table = createServiceClient().from('order_offers')
  if (used !== true) {
    const { error } = await table.update({ used_at: null }).eq('id', offerId)
    return error ? `Couldn't save: ${error.message}` : null
  }
  const { data: offer, error: readError } = await createServiceClient().from('order_offers').select('used_at, expires_at, orders(blanxer_status)').eq('id', offerId).maybeSingle()
  if (readError) return `Couldn't check the code: ${readError.message}`
  if (!offer) return 'This code no longer exists.'
  const status = (offer as unknown as { orders: { blanxer_status: string | null } | null }).orders?.blanxer_status
  if (isCodeCancelled(status)) return 'This code is cancelled, because the order it came with was returned or cancelled.'
  const now = new Date().toISOString()
  // Two people can't both use one code: only an unused, current one changes.
  const { data, error } = await table.update({ used_at: now }).eq('id', offerId).is('used_at', null).gt('expires_at', now).select('id')
  if (error) return `Couldn't save: ${error.message}`
  if (data.length > 0) return null
  return offer.used_at ? `This code was already used on ${formatDate(offer.used_at)}.` : Date.parse(offer.expires_at) > Date.now() ? 'Someone else has just marked this code used.' : `This code ended on ${formatDate(lastDay(offer.expires_at))}.`
}
