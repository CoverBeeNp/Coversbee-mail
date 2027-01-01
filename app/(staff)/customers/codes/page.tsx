import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { createServiceClient } from '@/lib/supabase/server'
import { CASES_PER_CODE, CASE_DAYS, CASE_DESIGNS, CASE_PERCENT, COMBO_ACCESSORY, COMBO_DAYS, codeCovers, isCodeCancelled } from '@/lib/offers/offers'
import { MISSING_TABLE } from '@/lib/offers/orderOffer'
import { PageNotes } from '../../PageNotes'
import { CodeList, type Code } from './CodeList'

export const metadata: Metadata = { title: 'Discount codes' }

export const dynamic = 'force-dynamic'

const LATEST = 1000

type Row = { id: string; template: string; order_id: string; code: string; expires_at: string; used_at: string | null; created_at: string; customers: { name: string | null } | null; orders: { blanxer_order_number: string | null; blanxer_status: string | null } | null }

function currentTime(): number {
  return Date.now()
}

export default async function CodesPage() {
  await requireUser()
  const { data, error } = await createServiceClient()
    .from('order_offers')
    .select('id, template, order_id, code, expires_at, used_at, created_at, customers(name), orders(blanxer_order_number, blanxer_status)')
    .not('code', 'is', null)
    .order('created_at', { ascending: false })
    .limit(LATEST)
  if (error && !MISSING_TABLE.includes(error.code)) throw new Error(`Failed to load the codes: ${error.message}`)
  const now = currentTime()
  const codes = ((data ?? []) as unknown as Row[]).map((row): Code => ({
    id: row.id,
    code: row.code,
    covers: codeCovers(row.template),
    orderId: row.order_id,
    orderNumber: row.orders?.blanxer_order_number ?? null,
    customer: row.customers?.name ?? 'Customer',
    sentAt: row.created_at,
    endsAt: row.expires_at,
    usedAt: row.used_at,
    ended: Date.parse(row.expires_at) <= now,
    cancelled: isCodeCancelled(row.orders?.blanxer_status),
  }))

  return (
    <div className="page">
      <div className="flex items-center gap-1.5">
        <h1 className="text-2xl font-bold text-ink">Discount codes</h1>
        <PageNotes
          notes={[
            `Every Delivered email carries its own code: ${CASE_PERCENT}% off ${CASE_DESIGNS.join(' or ')} for ${CASE_DAYS} days.`,
            `The email sent 8 weeks after an order carries one too: ${codeCovers('eight_weeks')}, for ${COMBO_DAYS} days. It covers one case of any design and one ${COMBO_ACCESSORY}, bought together.`,
            'What a code is for is shown under it. A code is good for that only.',
            'When a customer sends a screenshot, type its code here. If it is Ready to use, enter the lower price in Blanxer, then mark the code used.',
            `A ${CASE_PERCENT}% code covers up to ${CASES_PER_CODE} cases in one order. Every code ends at midnight Nepal time on its last day. Delivery is charged as usual.`,
            'If the order a code came with is returned or cancelled, the code is cancelled by itself.',
            'If a sale price is lower than the code price, the customer pays the sale price.',
            'The Ice Case price is for the case only. Lip gloss can be added at a discounted price.',
            'Check the code here and not only the screenshot, since a picture can be edited or sent twice.',
            'Sending the Delivered email again for the same order keeps its code and starts the two weeks again.',
          ]}
        />
      </div>
      <p className="mb-5 mt-1 text-sm text-muted">Check a code from a customer&apos;s screenshot, then mark it used.</p>
      <CodeList codes={codes} />
    </div>
  )
}
