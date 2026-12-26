import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { getDailyMetrics, getLineFacts, getOrderFacts, getReportExpenses, getRestockRows, type LineFact } from '@/lib/reports/cachedReports'
import { getBankBalance } from '@/lib/bankBalance/bankBalance'
import { dailySummaries, monthlyFromDaily, nepalToday } from '@/lib/metrics/dailyMetrics'
import { deviceModelPerformance, extractModel } from '@/lib/analytics/deviceModels'
import { colorPerformance } from '@/lib/analytics/colorPerformance'
import { normalizeKey } from '@/lib/analytics/nameGrouping'
import { expenseBreakdown } from '@/lib/analytics/expenseBreakdown'
import { isWithinRange } from '@/lib/analytics/dateRange'
import { returnsSummary } from '@/lib/analytics/returns'
import { customerMix } from '@/lib/analytics/customerMix'
import { overallMargin, productProfit } from '@/lib/analytics/productProfit'
import { basket, districtSales, orderTimes } from '@/lib/analytics/orderPatterns'
import { paymentMix } from '@/lib/analytics/payments'
import { periodTotals, previousRange } from '@/lib/analytics/periodCompare'
import { LATE_AFTER_DAYS, deliverySpeed, lateOrders } from '@/lib/analytics/deliverySpeed'
import { stockValue } from '@/lib/restock/phones'
import { formatDays, formatPercent, formatRupees } from '@/lib/format'
import { MoneySection } from './MoneySection'
import { ProductSection } from './ProductSection'
import { CustomerSection } from './CustomerSection'
import { DeliverySection } from './DeliverySection'
import { KpiTiles, type InsightGroup } from './KpiTiles'
import { PageNotes } from '../PageNotes'
import { DashboardTopBar } from './DashboardTopBar'

export const metadata: Metadata = { title: 'Finance data' }

export const dynamic = 'force-dynamic'

function currentTime(): Date {
  return new Date()
}

const SECTIONS = [
  { id: 'money', title: 'Money' },
  { id: 'products', title: 'Products' },
  { id: 'customers', title: 'Customers and orders' },
  { id: 'delivery', title: 'Delivery' },
]

const DEVICES_SHOWN = 10
// Ranges up to this many days show money by day instead of by month.
const BY_DAY_UP_TO = 45

// The colour and phone model reports take orders, so each line stands as one.
function asOrders(lines: LineFact[]) {
  return lines.map((line) => ({
    status: line.blanxer_status,
    parsedItems: [{ color: line.color, variant: line.variant, qty: line.qty ?? 0, lineTotal: line.line_total ?? 0 }],
  }))
}

function productBreakdown(lines: LineFact[]) {
  return { products: productProfit(lines), colors: colorPerformance(asOrders(lines)) }
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>
}) {
  await requireUser()
  const { from, to } = await searchParams
  const now = currentTime()
  // Loaded together rather than one after another.
  const [bankBalance, allOrders, allLines, allExpenses, dailyRows, restockRows] = await Promise.all([
    getBankBalance(),
    getOrderFacts(),
    getLineFacts(),
    getReportExpenses(),
    getDailyMetrics(),
    // The rest of the page still shows if stock can't be read.
    getRestockRows().catch(() => null),
  ])

  // Every figure goes by the Nepal day of the order.
  const inRange = (day: string | null) => isWithinRange(day ?? '', from, to)
  const orders = allOrders.filter((o) => inRange(o.order_day))
  const lines = allLines.filter((l) => inRange(l.order_day))
  const expenses = allExpenses.filter((e) => inRange(e.expense_date))

  // Revenue is order total net of the delivery charge, which is money
  // collected for the courier (Blanxer's own dashboard leaves it out too).
  const days = dailyRows.filter((row) => inRange(String(row.day)))
  const monthly = monthlyFromDaily(days)
  const byDay = days.length > 1 && days.length <= BY_DAY_UP_TO
  const range = from ? { from, to: to ?? nepalToday(now) } : null
  const before = range && range.from <= range.to ? previousRange(range) : null
  const previous = before && { ...periodTotals(dailyRows, before), range: before }

  // Worked out for the top phones only, so pressing one on the page shows its
  // products and colours without another trip.
  const deviceModels = deviceModelPerformance(asOrders(lines)).slice(0, DEVICES_SHOWN)
  const byModel = Object.fromEntries(
    deviceModels.map(({ model }) => [model, productBreakdown(lines.filter((l) => normalizeKey(extractModel(l.variant) ?? '') === normalizeKey(model)))])
  )

  const toDeliveryRow = (o: (typeof allOrders)[number]) => ({
    id: o.order_id,
    orderNumber: o.order_number,
    status: o.blanxer_status,
    createdAt: o.created_at,
    deliveredAt: o.delivered_at,
  })
  const returns = returnsSummary(orders.map((o) => ({ status: o.blanxer_status, createdAt: o.order_day ?? o.created_at })))
  const customers = customerMix(
    allOrders.map((o) => ({ status: o.blanxer_status, createdAt: o.order_day ?? o.created_at, customerId: o.customer_id })),
    (o) => inRange(o.createdAt)
  )
  const delivery = deliverySpeed(orders.map(toDeliveryRow))
  const orderBasket = basket(orders, lines)
  // Late orders and stock are about right now, so the date filter doesn't
  // apply to them.
  const late = lateOrders(allOrders.map(toDeliveryRow), now)
  const soldOut = restockRows?.filter((row) => row.status === 'out').length ?? 0

  const groups: InsightGroup[] = [
    {
      title: 'Orders',
      rows: [
        { label: 'Sold', value: orderBasket.orders.toLocaleString() },
        { label: 'Average order', value: orderBasket.averageOrder === null ? '—' : formatRupees(Math.round(orderBasket.averageOrder)) },
        { label: 'Cancelled or returned', value: formatPercent(returns.lostPercent) },
      ],
    },
    {
      title: 'Customers',
      rows: [
        { label: 'New', value: customers.newCustomers.toLocaleString() },
        { label: 'Returning', value: customers.returningCustomers.toLocaleString() },
        { label: 'Share returning', value: formatPercent(customers.returningPercent) },
      ],
    },
    {
      title: 'Right now',
      rows: [
        { label: `Late, open over ${LATE_AFTER_DAYS} days`, value: late.length.toLocaleString(), negative: late.length > 0, href: late.length > 0 ? '/overview#late' : undefined },
        { label: 'Sold out but still selling', value: restockRows ? soldOut.toLocaleString() : '—', negative: soldOut > 0, href: '/finance/restock' },
        { label: 'Typical delivery', value: formatDays(delivery.medianDays) },
      ],
    },
  ]

  return (
    <div className="page space-y-6">
      <DashboardTopBar from={from} to={to} bankBalance={bankBalance} />
      <KpiTiles monthly={monthly} hasFilter={Boolean(from || to)} groups={groups} margin={overallMargin(lines)} previous={previous} stock={restockRows && stockValue(restockRows)} />
      <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-1 text-sm print:hidden">
        {SECTIONS.map((section) => <a key={section.id} href={`#${section.id}`} className="text-link">{section.title}</a>)}
      </nav>
      <DataSection index={0}>
        <MoneySection periods={byDay ? dailySummaries(days) : monthly} byDay={byDay} breakdown={expenseBreakdown(expenses.map((e) => ({ categoryName: e.category?.name ?? 'Uncategorized', amount: e.amount })))} payments={paymentMix(orders)} />
      </DataSection>
      <DataSection index={1}>
        <ProductSection all={productBreakdown(lines)} byModel={byModel} deviceModels={deviceModels} />
      </DataSection>
      <DataSection index={2}>
        <CustomerSection customers={customers} places={districtSales(orders)} times={orderTimes(orders)} basket={orderBasket} monthly={monthly} />
      </DataSection>
      <DataSection index={3}>
        <DeliverySection returns={returns} delivery={delivery} />
      </DataSection>
      <PageNotes
        notes={[
          'Revenue is order totals less delivery charges, without cancelled or returned orders. It counts on the day the order was made, not when the money arrives.',
          'Expenses are what staff entered. Stock counts as an expense in the month it was paid for, so a big stock order makes that month look worse.',
          'What you keep from each Rs 100 counts only sales whose product cost is in Blanxer.',
          'Stock on hand is units left times their cost in Blanxer. Stock below zero counts as none.',
          `An order is late when it is still open after ${LATE_AFTER_DAYS} days. Typical delivery is the middle order: half arrive sooner, half later.`,
          `Money is shown by day for up to ${BY_DAY_UP_TO} days, and by month for longer.`,
          'A returning customer bought in an earlier month. A second order in the same month still counts as new. Days and months follow Nepal time.',
        ]}
      />
    </div>
  )
}

function DataSection({ index, children }: { index: number; children: React.ReactNode }) {
  const { id, title } = SECTIONS[index]
  return (
    <section id={id} className="scroll-mt-20 space-y-4 pt-2">
      <h2 className="text-xl font-bold text-ink">{title}</h2>
      {children}
    </section>
  )
}
