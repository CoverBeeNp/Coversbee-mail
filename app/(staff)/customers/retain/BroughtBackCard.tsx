import { BACK_WITHIN_DAYS, type BroughtBack } from '@/lib/customers/broughtBack'
import { formatCount, formatDate, formatPercent, formatRupees } from '@/lib/format'

const NAMES_SHOWN = 8

// Whether emailing customers brought them back, beside those who got nothing.
export function BroughtBackCard({ results, nameOf }: { results: { label: string; result: BroughtBack }[]; nameOf: Map<string, string> }) {
  const latest = results
    .filter(({ label }) => label !== 'Delivered, no email')
    .flatMap(({ label, result }) => result.back.map((back) => ({ ...back, label })))
    .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
    .slice(0, NAMES_SHOWN)
  return (
    <section className="table-shell mb-6">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-semibold text-ink">Did it bring them back?</h2>
        <p className="text-sm text-muted">Orders placed within {BACK_WITHIN_DAYS} days of the email.</p>
      </div>
      <table>
        <thead>
          <tr>
            <th>What they got</th>
            <th className="num">Sent</th>
            <th className="num">Came back</th>
            <th className="num max-md:hidden">Sales</th>
            <th className="num max-md:hidden">Still time to order</th>
          </tr>
        </thead>
        <tbody>
          {results.map(({ label, result }) => (
            <tr key={label}>
              <td className="text-ink">
                {label}
                <span className="block text-xs text-muted md:hidden">{formatRupees(Math.round(result.sales))}, {formatCount(result.waiting)} still have time</span>
              </td>
              <td className="num text-ink-soft">{label === 'Delivered, no email' ? `${formatCount(result.contacted)} orders` : formatCount(result.contacted)}</td>
              <td className="num whitespace-nowrap font-semibold text-ink">
                {formatCount(result.back.length)}
                {result.contacted > 0 && <span className="block text-xs font-normal text-muted">{formatPercent((result.back.length / result.contacted) * 100)}{result.waiting > 0 && ' so far'}</span>}
              </td>
              <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{formatRupees(Math.round(result.sales))}</td>
              <td className="num text-ink-soft max-md:hidden">{formatCount(result.waiting)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {latest.length > 0 && (
        <details className="border-t border-line px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-gold-text">See the latest who came back</summary>
          <ul className="mt-3 space-y-2">
            {latest.map((back) => (
              <li key={`${back.customerId}${back.contactedAt}`} className="flex flex-wrap justify-between gap-x-4">
                <span className="text-ink">{nameOf.get(back.customerId) ?? 'Customer'} <span className="text-muted">{back.label}, {formatDate(back.contactedAt)}</span></span>
                <span className="text-ink-soft">Ordered {formatDate(back.orderedAt)}, {formatRupees(Math.round(back.amount))}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
