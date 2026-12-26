import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth/requireUser'
import { getDailyMetrics, getReportExpenses, getReportOrders, type ReportOrder } from '@/lib/reports/cachedReports'
import { getBankBalance } from '@/lib/bankBalance/bankBalance'
import { monthlyFromDaily } from '@/lib/metrics/dailyMetrics'
import { productPerformance, type ProductPerformance } from '@/lib/analytics/products'
import { deviceModelPerformance, extractModel } from '@/lib/analytics/deviceModels'
import { colorPerformance, type ColorPerformance } from '@/lib/analytics/colorPerformance'
import { normalizeKey } from '@/lib/analytics/nameGrouping'
import { expenseBreakdown } from '@/lib/analytics/expenseBreakdown'
import { isWithinRange } from '@/lib/analytics/dateRange'
import { returnsSummary } from '@/lib/analytics/returns'
import { customerMix } from '@/lib/analytics/customerMix'
import { LATE_AFTER_DAYS, deliverySpeed, lateOrders } from '@/lib/analytics/deliverySpeed'
import { formatDays, formatPercent } from '@/lib/format'
import { DashboardCharts } from './DashboardCharts'
import { InsightCharts } from './InsightCharts'
import { KpiTiles, type InsightTile } from './KpiTiles'
import { DashboardTopBar } from './DashboardTopBar'

export const metadata: Metadata = { title: 'Finance data' }

export const dynamic = 'force-dynamic'

function currentTime(): Date {
  return new Date()
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>
}) {
  await requireUser()
  const { from, to } = await searchParams
  // Loaded together rather than one after another.
  const [bankBalance, allOrders, allExpenses, dailyRows] = await Promise.all([
    getBankBalance(),
    getReportOrders(),
    getReportExpenses(),
    getDailyMetrics(),
  ])

  const safeOrders = allOrders.filter((o) => isWithinRange(o.created_at, from, to))
  const safeExpenses = allExpenses.filter((e) => isWithinRange(e.expense_date, from, to))

  // Revenue, expenses, profit and units by Nepal month, from daily_metrics:
  // revenue there is order total net of the delivery charge, which is money
  // collected for the courier (Blanxer's own dashboard leaves it out too).
  const monthly = monthlyFromDaily(dailyRows.filter((row) => isWithinRange(String(row.day), from, to)))
  const products = productPerformance(
    safeOrders.map((o) => ({ status: o.status, parsedItems: o.parsed_items ?? [] }))
  )
  const deviceModels = deviceModelPerformance(
    safeOrders.map((o) => ({ status: o.status, parsedItems: o.parsed_items ?? [] }))
  ).slice(0, 10)
  const colors = colorPerformance(
    safeOrders.map((o) => ({ status: o.status, parsedItems: o.parsed_items ?? [] }))
  )
  const breakdown = expenseBreakdown(
    safeExpenses.map((e) => ({ categoryName: e.category?.name ?? 'Uncategorized', amount: e.amount }))
  )

  // Per-model breakdown for the small set of top device models, so clicking
  // a bar on that chart can show which products and colors it's made of
  // without a round trip — computed only for the top 10, not every model,
  // since that's all the chart ever shows.
  const productsByModel: Record<string, ProductPerformance[]> = {}
  const colorsByModel: Record<string, ColorPerformance[]> = {}
  for (const deviceModel of deviceModels) {
    const key = normalizeKey(deviceModel.model)
    const ordersForModel = safeOrders.map((o) => ({
      status: o.status,
      parsedItems: (o.parsed_items ?? []).filter((item) => normalizeKey(extractModel(item.variant) ?? '') === key),
    }))
    productsByModel[deviceModel.model] = productPerformance(ordersForModel)
    colorsByModel[deviceModel.model] = colorPerformance(ordersForModel)
  }

  const toDeliveryRow = (o: ReportOrder) => ({
    id: o.id,
    orderNumber: o.blanxer_order_number,
    status: o.status,
    createdAt: o.created_at,
    deliveredAt: o.delivered_at,
  })
  const returns = returnsSummary(
    safeOrders.map((o) => ({ status: o.status, createdAt: o.created_at, parsedItems: o.parsed_items ?? [] }))
  )
  const customers = customerMix(
    allOrders.map((o) => ({ status: o.status, createdAt: o.created_at, customerId: o.customer_id })),
    (o) => isWithinRange(o.createdAt, from, to)
  )
  const delivery = deliverySpeed(safeOrders.map(toDeliveryRow))
  // Late orders are about right now, so the date filter doesn't apply to them.
  const late = lateOrders(allOrders.map(toDeliveryRow), currentTime())

  const insights: InsightTile[] = [
    { label: 'Lost orders', value: formatPercent(returns.lostPercent), note: `of ${returns.orders.toLocaleString()} orders` },
    { label: 'Cancelled', value: returns.cancelled.toLocaleString() },
    { label: 'Returned', value: returns.returned.toLocaleString() },
    { label: 'New customers', value: customers.newCustomers.toLocaleString() },
    { label: 'Returning', value: customers.returningCustomers.toLocaleString() },
    { label: 'Returning share', value: formatPercent(customers.returningPercent) },
    { label: 'Typical delivery', value: formatDays(delivery.medianDays), note: `${delivery.measured.toLocaleString()} orders` },
    { label: '90% arrive within', value: formatDays(delivery.p90Days) },
    {
      label: 'Late right now',
      value: late.length.toLocaleString(),
      tone: late.length > 0 ? 'negative' : 'plain',
      note: `Open over ${LATE_AFTER_DAYS} days`,
    },
  ]

  return (
    <div className="page space-y-6">
      <h1 className="text-2xl font-bold text-ink">Data</h1>
      <DashboardTopBar from={from} to={to} bankBalance={bankBalance} />
      <KpiTiles monthly={monthly} hasFilter={Boolean(from || to)} insights={insights} />
      <DashboardCharts
        monthly={monthly}
        products={products}
        deviceModels={deviceModels}
        colors={colors}
        breakdown={breakdown}
        productsByModel={productsByModel}
        colorsByModel={colorsByModel}
      />
      <InsightCharts returns={returns} customers={customers} delivery={delivery} late={late} />
    </div>
  )
}
