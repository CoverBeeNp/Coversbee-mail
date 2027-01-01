import type { Metadata } from 'next'
import Link from 'next/link'
import { requireUser } from '@/lib/auth/requireUser'
import { OFFERS_MAX_AGE_MINUTES, tryLoadOffers } from '@/lib/blanxer/offers'
import { nepalToday } from '@/lib/nepalTime'
import { offerResult } from '@/lib/planner/offerResult'
import { clearStock } from '@/lib/planner/clearStock'
import { loadEvents } from '@/lib/planner/loadEvents'
import { getLineFacts, getRestockRows } from '@/lib/reports/cachedReports'
import { PlannerReport } from './PlannerReport'

export const metadata: Metadata = { title: 'Events & offers' }

export const dynamic = 'force-dynamic'

export default async function PlannerPage() {
  await requireUser()
  const now = new Date()
  const today = nepalToday(now)
  // The stock, the sales and Blanxer can each be missing without taking the
  // events with them.
  const stockLoad = Promise.all([getRestockRows(), getLineFacts()]).catch((error) => {
    console.error('Could not load stock for the events page:', (error as Error).message)
    return null
  })
  const [events, offers, stock] = await Promise.all([loadEvents(today), tryLoadOffers(now), stockLoad])
  if (!events) {
    return (
      <div className="page space-y-6">
        <h1 className="text-2xl font-bold text-ink">Events &amp; offers</h1>
        <p className="card text-sm text-muted">Events can&apos;t be shown yet: the database is missing the events update (migration 0030). <Link href="/overview" className="text-link">Back to Today</Link></p>
      </div>
    )
  }
  const [rows, lines] = stock ?? [null, null]
  return (
    <PlannerReport
      events={events}
      offers={offers?.map((offer) => ({
        ...offer,
        result: lines && offer.state === 'ended' && offer.startsOn && offer.endsOn ? offerResult(lines, offer.products, offer.startsOn, offer.endsOn) : null,
      })) ?? null}
      designs={rows && clearStock(rows, lines, today)}
      offersMinutes={OFFERS_MAX_AGE_MINUTES}
      today={today}
    />
  )
}
