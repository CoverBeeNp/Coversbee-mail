import type { MonthReport } from '@/lib/closing/monthReport'
import { formatCount, formatMonthLong, formatPercent, formatRupees, formatUsd } from '@/lib/format'
import { lastDayOf, nextMonthKey, previousMonthKey } from '@/lib/statements/monthKey'
import { CHART } from '@/lib/chartTheme'
import { SplitBar } from '../../charts/parts'
import { BankCheck } from './BankCheck'
import { Figures, NumberTable, ReportSection, type NumberRow } from './ReportSheet'

const items = (count: number) => `${formatCount(count)} ${count === 1 ? 'item' : 'items'}`
const rupees = (value: number) => formatRupees(Math.round(value))

function dayName(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' })
}

function Words({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 max-w-prose text-sm text-ink-soft">{children}</p>
}

function changeWords(now: number, before: number): string {
  const percent = formatPercent(Math.abs(((now - before) / before) * 100))
  return now >= before ? `up ${percent}` : `down ${percent}`
}

// The month told in the order staff wrote their own reports: sales, costs and
// profit, what sold, returns, the bank, then the target. Also the live preview
// while closing, so it sizes to its box, not to the screen, and the balance may
// not be typed yet.
export function MonthReportView({ report, balanceEntered = true }: { report: MonthReport; balanceEntered?: boolean }) {
  const { sales, running, bank } = report
  const name = formatMonthLong(report.month)
  const lastName = formatMonthLong(previousMonthKey(report.month))
  const others = report.units - report.best.reduce((sum, b) => sum + b.units, 0)
  const itemShare = (count: number) => (report.units > 0 ? formatPercent((count / report.units) * 100) : '—')
  const share = (value: number) => (sales.total > 0 ? formatPercent((value / sales.total) * 100) : '—')
  const each = (value: number) => (report.units > 0 ? rupees(value / report.units) : '—')
  const line = (label: string, value: number, more: Partial<NumberRow> = {}): NumberRow => ({ label, values: [rupees(value), share(value), each(value)], ...more })

  // Items aren't split by channel, so a channel has no figure for each item.
  const channel = (label: string, value: number, more: Partial<NumberRow> = {}): NumberRow => ({ label, values: [rupees(value), share(value), ''], ...more })
  // The one chart: the rest of the report is figures.
  const split = [
    { key: 'product', label: 'Product cost', value: running.productCost, color: CHART.expenses },
    { key: 'ads', label: 'Ads', value: running.ads, color: CHART.ads },
    { key: 'packaging', label: 'Packaging', value: running.packaging, color: CHART.countMid },
    { key: 'cancelled', label: 'Cancelled', value: running.cancelledDelivery, color: CHART.loss },
    { key: 'profit', label: 'Profit', value: running.profit, color: CHART.profit },
  ].map((part) => ({ ...part, display: `Rs ${((part.value / sales.total) * 100).toFixed(1)}` }))

  return (
    <div className="@container space-y-10">
      <div className="space-y-6">
        <p className="max-w-prose text-lg leading-relaxed text-ink-soft">
          {name} brought in {rupees(sales.total)} from {items(report.units)}{sales.last > 0 && <>, {changeWords(sales.total, sales.last)} on {lastName}</>}.
          {' '}After product cost, ads, packaging and cancelled deliveries, that left {running.profit < 0 ? `a loss of ${rupees(-running.profit)}` : `a profit of ${rupees(running.profit)}`}.
        </p>
        <Figures
          figures={[
            { label: 'Sales', value: rupees(sales.total), note: sales.last > 0 ? `${lastName}: ${rupees(sales.last)}` : null },
            { label: running.profit < 0 ? 'Loss' : 'Profit', value: rupees(Math.abs(running.profit)), tone: running.profit < 0 ? 'text-negative' : 'text-positive', note: running.lastProfit !== null ? `${lastName}: ${rupees(running.lastProfit)}` : null },
            { label: 'Kept from sales', value: running.profit > 0 ? formatPercent(running.margin) : '—' },
            { label: 'Closing balance', value: balanceEntered ? rupees(bank.closing) : 'Not entered', note: bank.opening !== null ? `Started with ${rupees(bank.opening)}` : null },
          ]}
        />
      </div>

      <ReportSection title="Sales, costs and profit">
        <NumberTable
          columns={['', 'Amount', 'Of sales', 'Each item']}
          rows={[
            channel('Entered by staff', sales.staff, { detail: 'Instagram and others' }),
            channel('Website', sales.website),
            channel('Daraz and other', sales.outside, { detail: 'Outside Blanxer' }),
            line('Total sales', sales.total, { strong: true }),
            line('Product cost', running.productCost, { detail: running.unitsWithoutCost > 0 ? `${items(running.unitsWithoutCost)} with no cost in Blanxer left out` : undefined }),
            line('Ads', running.ads, { detail: running.adsUsd ? `${formatUsd(running.adsUsd)} at Rs ${running.adsRate} a dollar` : undefined }),
            line('Packaging', running.packaging, { detail: `${items(report.units)} at ${formatRupees(running.packagingPerItem)}` }),
            line('Cancelled deliveries', running.cancelledDelivery),
            line('Total running costs', running.total, { strong: true }),
            line(running.profit < 0 ? 'Loss' : 'Profit', Math.abs(running.profit), { strong: true, tone: running.profit < 0 ? 'text-negative' : 'text-positive' }),
          ]}
        />
        {running.profit >= 0 && sales.total > 0 && (
          <div className="mt-6 break-inside-avoid">
            <h3 className="mb-2 text-sm font-semibold text-ink">Where each Rs 100 of sales went</h3>
            <SplitBar parts={split} />
          </div>
        )}
        <Words>Salary, new stock and other costs are under the bank balance, because they aren&apos;t tied to the items sold this month.</Words>
      </ReportSection>

      <div className="grid grid-cols-1 gap-10 @3xl:grid-cols-2">
        <ReportSection title="What sold">
          <NumberTable
            columns={['Design', 'Items', 'Of all items']}
            rows={[
              ...report.best.map((b) => ({ label: b.name, values: [formatCount(b.units), itemShare(b.units)] })),
              ...(others > 0 ? [{ label: 'Every other design', values: [formatCount(others), itemShare(others)] }] : []),
              { label: 'Total', values: [formatCount(report.units), itemShare(report.units)], strong: true },
            ]}
          />
        </ReportSection>
        <ReportSection title="Orders">
          <NumberTable
            columns={['', 'This month']}
            rows={[
              { label: 'Orders sold', values: [formatCount(report.orders)] },
              { label: 'Items sold', values: [formatCount(report.units)] },
              { label: 'Average sale for each item', values: [each(sales.total)] },
              { label: 'Cancelled orders', values: [formatCount(report.cancelled)] },
              { label: 'Returned orders', values: [formatCount(report.returned)] },
              ...(report.target !== null ? [{ label: 'Sales target', detail: sales.total >= report.target ? `Passed by ${rupees(sales.total - report.target)}` : `Short by ${rupees(report.target - sales.total)}`, values: [rupees(report.target)] }] : []),
              ...(report.nextTarget !== null ? [{ label: `Target for ${formatMonthLong(nextMonthKey(report.month))}`, values: [rupees(report.nextTarget)] }] : []),
            ]}
          />
        </ReportSection>
      </div>

      <ReportSection title="Bank balance">
        <BankCheck start={bank.opening} sales={sales.total} paid={bank.paidTotal} closing={balanceEntered ? bank.closing : null} adsOwed={bank.adsOwed} />
        <div className="mt-6 grid grid-cols-1 gap-x-10 gap-y-6 @3xl:grid-cols-2">
          <div>
            {bank.paid.length === 0 ? <p className="text-sm text-muted">No costs this month.</p> : <NumberTable columns={['Costs Coversbee paid or owes', 'Amount']} rows={[...bank.paid.map((p) => ({ label: p.what, values: [rupees(p.amount)] })), { label: 'Total', values: [rupees(bank.paidTotal)], strong: true }]} />}
          </div>
          <div>
            <NumberTable
              columns={['Closing balance', 'Amount']}
              rows={[
                { label: `In the bank on ${dayName(lastDayOf(report.month))}`, values: [rupees(bank.bank)] },
                { label: 'Still with NCM and Fonepay', values: [rupees(bank.courier)] },
                ...(bank.unpaid > 0 ? [{ label: 'Costs not paid by then', values: [rupees(-bank.unpaid)] }] : []),
                ...bank.adsOwed.map((o) => ({ label: `Ads to pay back to ${o.name}`, values: [rupees(-o.amount)] })),
                { label: 'Final balance', values: [rupees(bank.closing)], strong: true },
              ]}
            />
          </div>
          {bank.byOthers.length > 0 && (
            <div>
                <NumberTable columns={['Paid by someone else', 'Amount']} rows={bank.byOthers.map((c) => ({ label: c.what, values: [rupees(c.amount)] }))} />
            </div>
          )}
        </div>
        {bank.owed.length > 0 && <Words>Kept separate and not taken off above: {bank.owed.map((o) => `${rupees(o.amount)} to pay back to ${o.name}`).join(', ')}.</Words>}
      </ReportSection>

      {report.notes && (
        <ReportSection title="Notes and plans">
          <p className="max-w-prose whitespace-pre-line text-ink-soft">{report.notes}</p>
        </ReportSection>
      )}
    </div>
  )
}
