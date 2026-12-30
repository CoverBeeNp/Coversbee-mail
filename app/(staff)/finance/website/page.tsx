import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { nepalToday } from '@/lib/nepalTime'
import { getLineFacts, getOrderFacts, getRestockRows } from '@/lib/reports/cachedReports'
import { GoogleAnalyticsError } from '@/lib/website/googleAnalytics'
import { loadTraffic, TRAFFIC_MAX_AGE_MINUTES } from '@/lib/website/loadTraffic'
import { cartPicks, caseRows, isDay, shopEventRange, trafficRange, trend, websiteOrderDays, SHOP_EVENTS_FROM } from '@/lib/website/traffic'
import { formatCount, formatDate } from '@/lib/format'
import { PageNotes } from '../../PageNotes'
import { DateRangeFilter } from '../DateRangeFilter'
import { WebsiteReport } from './WebsiteReport'

export const metadata: Metadata = { title: 'Website' }

export const dynamic = 'force-dynamic'

export default async function WebsitePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireUser()
  const params = await searchParams
  const from = isDay(params.from) ? params.from : undefined
  const to = isDay(params.to) ? params.to : undefined
  const range = trafficRange(from, to, nepalToday(new Date()))

  const shell = (body: React.ReactNode) => (
    <div className="page space-y-6">
      <div>
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-bold text-ink">Website</h1>
          <PageNotes notes={NOTES} />
        </div>
        <p className="mt-1 text-sm text-muted">Who visits coversbee.com.np from Nepal, where they come from, and which cases they look at.</p>
      </div>
      <DateRangeFilter from={from} to={to} basePath="/finance/website" />
      {body}
    </div>
  )

  if (!range) return shell(<Message>These dates hold no days yet. Pick a start date that is before the end date and not after today.</Message>)

  const [traffic, orders, lines, stock] = await Promise.all([
    loadTraffic(range).catch((error: unknown) => (error instanceof Error ? error : new Error('Unknown error'))),
    getOrderFacts().catch(() => null),
    getLineFacts().catch(() => null),
    getRestockRows().catch(() => null),
  ])

  if (traffic === null) {
    return shell(
      <div className="card max-w-prose space-y-2 text-sm">
        <h2 className="font-semibold text-ink">Google Analytics isn&apos;t connected yet</h2>
        <p className="text-ink-soft">Add <strong>GA4_PROPERTY_ID</strong> and <strong>GA4_SERVICE_ACCOUNT_KEY</strong> to the app&apos;s settings in Vercel, then redeploy. docs/setup.md in the code says what goes in each one.</p>
      </div>
    )
  }
  if (traffic instanceof Error) {
    return shell(
      <div className="card max-w-prose space-y-2 text-sm">
        <p className="text-negative">Couldn&apos;t read Google Analytics: {traffic.message}</p>
        {traffic instanceof GoogleAnalyticsError && traffic.status === 403 && (
          <p className="text-ink-soft">Check that the service account has the Viewer role under Property access management in Google Analytics, and that the Google Analytics Data API is enabled in Google Cloud.</p>
        )}
        <p className="text-muted">Everything else in the app works as usual.</p>
      </div>
    )
  }
  if (traffic.visits === 0) return shell(<Message>Google Analytics counted no visits from Nepal in these dates{traffic.elsewhere > 0 && `, and ${formatCount(traffic.elsewhere)} from elsewhere`}.</Message>)

  // Orders from before Analytics was set up have no visits to compare with.
  const counted = { start: traffic.days[0]?.day ?? range.start, end: range.end }
  const orderDays = orders && websiteOrderDays(orders, counted)
  const eventRange = shopEventRange(range)
  return shell(
    <WebsiteReport
      visitors={traffic.visitors}
      visits={traffic.visits}
      elsewhere={traffic.elsewhere}
      orders={orderDays && orderDays.length}
      trend={trend(traffic.days, orderDays ?? [], counted)}
      sources={traffic.sources}
      pages={traffic.pages}
      cities={traffic.cities}
      devices={traffic.devices}
      steps={traffic.steps}
      picks={eventRange && stock ? cartPicks(traffic.cartOptions, stock) : null}
      cases={eventRange && lines && stock ? caseRows(traffic.items, lines, stock, eventRange) : null}
      eventsFrom={eventRange?.start ?? null}
      warnings={[
        traffic.thresholded && 'Google left out some small numbers to protect visitors’ privacy, so parts of this page can add up to less than the totals.',
        traffic.timeZone && !/^Asia\/Kath?mandu$/.test(traffic.timeZone) && `Google Analytics counts these days in ${traffic.timeZone} time, not Nepal time. Change it in Google Analytics under Admin, Property details.`,
      ].filter((warning): warning is string => Boolean(warning))}
    />
  )
}

function Message({ children }: { children: React.ReactNode }) {
  return <div className="card"><p className="text-sm text-muted">{children}</p></div>
}

const NOTES = [
  'Everything here counts visits from Nepal only, because that is where the customers are and many visits from abroad look like bots. Google guesses the country from the internet connection, so a customer using a VPN is left out.',
  'Visitors, visits and where they came from are Google Analytics figures. People who block tracking aren’t counted, so the real numbers are higher.',
  `Google takes a day or two to finish counting, so the latest days can still go up. This page asks Google again after ${TRAFFIC_MAX_AGE_MINUTES} minutes.`,
  'A visitor is one browser. Someone who uses both a phone and a computer counts twice. One visitor can make several visits.',
  `Opened cases, carts and checkouts are counted from ${formatDate(SHOP_EVENTS_FROM)}, when the shop began sending them. Earlier dates show visits only.`,
  'Website orders come from Blanxer, without cancelled and returned ones, starting from the first day Google counted a visit. The Ordered step comes from Google, so it can be lower.',
  'Sold counts units of that case sold on the website and through staff in the same days, because many people look on the website and then order on Instagram.',
  'Phones, colours and exact cases are what people put in the cart, not what they looked at: the shop doesn’t say which phone someone was viewing. A case that fits several phones counts under each, so phones can add up to more than the carts.',
  'The first page is where a visit began. Google guesses the city from the internet connection, which can be wrong, most of all on mobile data.',
  'In stock is what Blanxer holds now, not on the day the case was viewed. Cases are matched by name, so one renamed since shows no stock.',
]
