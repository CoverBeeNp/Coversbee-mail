import { MATCH_WITHIN } from '@/lib/statements/ledger'
import { formatRupees } from '@/lib/format'
import type { Owed } from '@/lib/statements/paidBy'
import { gapText } from './gapText'

const rupees = (value: number) => formatRupees(Math.round(value))

// The month's money as one sum: what it started with, what came in, what was
// paid, and whether the bank ended up where that says. Ads still to
// be paid back are already out of both sides.
export function BankCheck({ start, sales, paid, closing, adsOwed = [] }: { start: number | null; sales: number; paid: number; closing: number | null; adsOwed?: Owed[] }) {
  const expected = start === null ? null : start + sales - paid
  const gap = expected === null || closing === null ? null : closing - expected
  const steps = [
    { sign: '', label: 'Started with', value: start === null ? 'Not entered' : rupees(start) },
    { sign: '+', label: 'Sales', value: rupees(sales) },
    { sign: '−', label: adsOwed.length > 0 ? 'Costs, with ads owed' : 'Costs paid', value: rupees(paid) },
    { sign: '=', label: 'Expected', value: expected === null ? '—' : rupees(expected) },
  ]
  return (
    <div className="@container">
      <div className="grid grid-cols-1 @3xl:grid-cols-[minmax(0,1fr)_auto]">
        <dl className="grid grid-cols-1 @xl:grid-cols-4 @xl:items-end @xl:py-1">
          {steps.map((step) => (
            <div key={step.label} className="relative flex items-baseline justify-between gap-4 py-1.5 pl-6 @xl:block @xl:py-0">
              <span aria-hidden className="absolute left-0 text-lg font-medium text-muted @xl:bottom-0">{step.sign}</span>
              <dt className="text-sm text-muted">{step.label}</dt>
              <dd className="whitespace-nowrap font-bold tabular-nums text-ink @xl:mt-0.5 @xl:text-lg">{step.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-baseline justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-white @3xl:ml-6 @3xl:mt-0 @3xl:block">
          <p className="text-sm text-white/80">{adsOwed.length > 0 ? 'Final balance, after ads owed' : 'Final balance, NCM and Fonepay included'}</p>
          <p className="whitespace-nowrap text-xl font-bold tabular-nums text-gold">{closing === null ? 'Not entered' : rupees(closing)}</p>
        </div>
      </div>
      {gap !== null && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          {Math.abs(gap) <= MATCH_WITHIN ? <span className="badge-success">Matches</span> : <span className={gap < 0 ? 'badge-danger' : 'badge-gold'}>Doesn&apos;t match</span>}
          {gapText(gap)}{Math.round(gap) !== 0 && ' than expected'}
        </p>
      )}
      {adsOwed.length > 0 && (
        <p className="mt-3 text-sm text-ink-soft">
          Ads still to pay back are already taken off the expected balance and the final balance: {adsOwed.map((o) => `${rupees(o.amount)} to ${o.name}`).join(', ')}.
        </p>
      )}
    </div>
  )
}
