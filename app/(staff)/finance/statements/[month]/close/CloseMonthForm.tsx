'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { closeMonth } from '@/lib/closing/closeMonth'
import { answersProblem, buildMonthReport, type MonthAnswers, type MonthFacts } from '@/lib/closing/monthReport'
import { BUSINESS_PAYER, isBusinessPayer } from '@/lib/statements/paidBy'
import { lastDayOf, nextMonthKey } from '@/lib/statements/monthKey'
import { formatCount, formatDate, formatMonthLong, formatRupees } from '@/lib/format'
import { MonthReportView } from '../../MonthReportView'
import { RepaidTo } from '../../../RepaidTo'

type OtherRow = { key: number; what: string; categoryId: string; amount: string; paidBy: string }
type Category = { id: string; name: string }

const rupees = (value: number) => formatRupees(Math.round(value))
const start = (value: number) => (value > 0 ? String(value) : '')

function Field({ label, hint, value, onChange, step = '0.01', negative = false, disabled }: { label: string; hint?: string; value: string; onChange: (value: string) => void; step?: string; negative?: boolean; disabled?: boolean }) {
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <input type="number" inputMode="decimal" step={step} min={negative ? undefined : 0} className="field-input mt-1 font-normal" value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
      {hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}
    </label>
  )
}

function Part({ title, about, children }: { title: string; about?: React.ReactNode; children: React.ReactNode }) {
  return (
    <fieldset className="card min-w-0">
      <legend className="contents"><span className="block font-semibold text-ink">{title}</span></legend>
      {about && <p className="mt-1 text-sm text-muted">{about}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </fieldset>
  )
}

export function CloseMonthForm({ facts, lastRate, salary, adsPaidBy, packaging, people, notes, categories, ended }: { facts: MonthFacts; lastRate: number | null; salary: number; adsPaidBy: string; packaging: number; people: string[]; notes: string; categories: Category[]; ended: boolean }) {
  const router = useRouter()
  const [form, setForm] = useState({
    daraz: '', darazItems: '', adsUsd: start(facts.metaSpend), adsRate: '', adsPaidBy, salary: start(salary), cancelledDelivery: '',
    packagingPerItem: String(packaging), bank: '', courier: '', unpaid: '', nextTarget: '', notes,
  })
  const [adsOwed, setAdsOwed] = useState(false)
  const [adsRepayTo, setAdsRepayTo] = useState('')
  const [others, setOthers] = useState<OtherRow[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (key: keyof typeof form) => (value: string) => setForm((now) => ({ ...now, [key]: value }))
  const setOther = (key: number, change: Partial<OtherRow>) => setOthers((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)))

  const answers: MonthAnswers = {
    daraz: Number(form.daraz), darazItems: Number(form.darazItems), adsUsd: Number(form.adsUsd), adsRate: Number(form.adsRate), adsPaidBy: form.adsPaidBy, adsOwed, adsRepayTo,
    salary: Number(form.salary), cancelledDelivery: Number(form.cancelledDelivery), packagingPerItem: Number(form.packagingPerItem),
    others: others.map((o) => ({ what: o.what, categoryId: o.categoryId, amount: Number(o.amount), paidBy: o.paidBy })),
    bank: Number(form.bank), courier: Number(form.courier), unpaid: Number(form.unpaid),
    nextTarget: form.nextTarget === '' ? null : Number(form.nextTarget), notes: form.notes,
  }
  const report = buildMonthReport(facts, answers)
  const adsRecorded = facts.costs.filter((c) => c.isAd).reduce((sum, c) => sum + c.amount, 0)
  const name = formatMonthLong(facts.month)
  const lastDay = formatDate(lastDayOf(facts.month))

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const problem = answersProblem(answers)
    if (problem) return setError(problem)
    setPending(true)
    setError(null)
    try {
      const failed = await closeMonth(facts.month, answers)
      if (failed) setError(failed)
      else {
        router.push(`/finance/statements/${facts.month}`)
        router.refresh()
      }
    } catch {
      setError("Couldn't tell whether the month was saved. Check Statements before trying again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={save} className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[26rem_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        <Part title="Sales" about={`${rupees(facts.website + facts.staff + facts.outside)} is already here from Blanxer and orders entered outside it.`}>
          {facts.darazEntered ? (
            <p className="text-sm text-ink-soft">Daraz sales for {name} are already entered.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Daraz sales (Rs)" hint="After Daraz's fee" value={form.daraz} onChange={set('daraz')} />
              <Field label="Items sold" value={form.darazItems} onChange={set('darazItems')} step="1" />
            </div>
          )}
        </Part>

        <Part title="Ads" about="What Meta says was spent. Change it if the card was charged a different amount.">
          {adsRecorded > 0 ? (
            <p className="text-sm text-ink-soft">{rupees(adsRecorded)} of ads is already in Expenses for {name}, so nothing more is added.</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Spent ($)" value={form.adsUsd} onChange={set('adsUsd')} />
                <Field label="Rupees per dollar" hint={`The rate paid for ${name}${lastRate ? `. Last used: ${lastRate}` : ''}`} value={form.adsRate} onChange={set('adsRate')} />
              </div>
              <label className="block text-sm font-medium text-ink">
                Paid by
                <input type="text" className="field-input mt-1 font-normal" value={form.adsPaidBy} onChange={(e) => set('adsPaidBy')(e.target.value)} placeholder={BUSINESS_PAYER} />
              </label>
              {!isBusinessPayer(form.adsPaidBy) && (
                <RepaidTo payer={form.adsPaidBy} people={people} owed={adsOwed} onOwed={setAdsOwed} value={adsRepayTo} onChange={setAdsRepayTo} />
              )}
              <p className="text-sm text-ink-soft">{answers.adsUsd > 0 && !answers.adsRate ? 'Enter the rate to count the ads in the report.' : `Records ${rupees(answers.adsUsd * answers.adsRate || 0)} in Expenses.`}</p>
            </>
          )}
        </Part>

        <Part title="Other costs" about={facts.costs.length > 0 ? 'Already in Expenses for this month:' : 'Nothing is in Expenses for this month yet.'}>
          {facts.costs.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line bg-paper px-3 text-sm">
              {facts.costs.map((c, i) => (
                <li key={i} className="flex justify-between gap-4 py-2">
                  <span className="min-w-0 text-ink-soft">{c.what}{!isBusinessPayer(c.paidBy) && `, by ${c.paidBy}`}</span>
                  <span className="whitespace-nowrap tabular-nums text-ink">{rupees(c.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-ink-soft">Add only what is missing. Each amount is saved to Expenses, dated {lastDay}.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Operator salary (Rs)" value={form.salary} onChange={set('salary')} />
            <Field label="Cancelled deliveries (Rs)" hint="Charges the store paid" value={form.cancelledDelivery} onChange={set('cancelledDelivery')} />
          </div>
          {others.map((row) => (
            <div key={row.key} className="space-y-3 rounded-lg border border-line p-3">
              <label className="block text-sm font-medium text-ink">
                What for
                <input type="text" className="field-input mt-1 font-normal" value={row.what} onChange={(e) => setOther(row.key, { what: e.target.value })} />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount (Rs)" value={row.amount} onChange={(amount) => setOther(row.key, { amount })} />
                <label className="block text-sm font-medium text-ink">
                  Paid by
                  <input type="text" className="field-input mt-1 font-normal" value={row.paidBy} onChange={(e) => setOther(row.key, { paidBy: e.target.value })} />
                </label>
              </div>
              <label className="block text-sm font-medium text-ink">
                Category
                <select className="field-input mt-1 font-normal" value={row.categoryId} onChange={(e) => setOther(row.key, { categoryId: e.target.value })}>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <button type="button" className="text-link text-sm" onClick={() => setOthers((rows) => rows.filter((r) => r.key !== row.key))}>Remove</button>
            </div>
          ))}
          <button type="button" className="btn-outline" onClick={() => setOthers((rows) => [...rows, { key: (rows.at(-1)?.key ?? 0) + 1, what: '', categoryId: categories[0]?.id ?? '', amount: '', paidBy: BUSINESS_PAYER }])}>Add another cost</button>
        </Part>

        <Part title="Packaging" about="Boxes, mailers and labels. Change the price whenever yours changes: the next month starts from it.">
          <Field label="Cost for each item (Rs)" value={form.packagingPerItem} onChange={set('packagingPerItem')} />
          <p className="text-sm text-ink-soft">{formatCount(report.units)} {report.units === 1 ? 'item' : 'items'} come to {rupees(report.running.packaging || 0)}. This only counts in the report&apos;s profit. What you pay for packaging goes in Expenses when you buy it.</p>
        </Part>

        <Part title="Bank balance" about={`On ${lastDay}. Count the money in the bank, and what NCM and Fonepay hold that hasn't reached the bank yet.`}>
          <label className="block text-sm font-medium text-ink">
            Final balance, NCM and Fonepay included (Rs)
            <input type="number" inputMode="decimal" step="0.01" className="field-input mt-1 font-normal" value={form.bank} onChange={(e) => set('bank')(e.target.value)} required />
          </label>
          <Field label="Of that, still with NCM and Fonepay (Rs)" hint="Part of the final balance above, not added to it" value={form.courier} onChange={set('courier')} />
          <Field label="Costs above not paid by then (Rs)" hint="Such as a salary paid in the first days of the next month. Leave out ads being paid back: they come off by themselves" value={form.unpaid} onChange={set('unpaid')} />
          <p className="text-sm text-ink-soft">
            {form.bank !== '' && `Closing balance ${rupees(report.bank.closing || 0)}.`}
            {form.bank !== '' && report.bank.gap !== null && ` ${Math.abs(report.bank.gap) < 1 ? 'It agrees with sales and costs.' : `That is ${rupees(Math.abs(report.bank.gap))} ${report.bank.gap > 0 ? 'more' : 'less'} than sales and costs say.`}`}
          </p>
        </Part>

        <Part title="Next month">
          <Field label={`Sales target for ${formatMonthLong(nextMonthKey(facts.month))} (Rs)`} hint="Leave empty to keep the current one" value={form.nextTarget} onChange={set('nextTarget')} step="1" />
          <label className="block text-sm font-medium text-ink">
            Notes and plans
            <textarea rows={6} className="field-input mt-1 font-normal" value={form.notes} onChange={(e) => set('notes')(e.target.value)} />
            <span className="mt-1 block text-xs font-normal text-muted">What went well, what to change, and what to launch next. You can change them on the report later.</span>
          </label>
        </Part>

        <div className="space-y-3">
          {error && <p className="alert-error" role="alert">{error}</p>}
          <button type="submit" className="btn-primary" disabled={pending || !ended}>{pending ? 'Closing…' : `Close ${name}`}</button>
          <p className="text-sm text-muted">{ended ? 'This saves the costs, the balance and the report together.' : `You can close ${name} once it has ended. Until then this is a preview, and nothing you type is kept.`}</p>
        </div>
      </div>

      <section aria-label="Report preview" className="card min-w-0 xl:sticky xl:top-6 xl:max-h-[calc(100dvh-3rem)] xl:overflow-y-auto">
        <p className="mb-4 text-sm text-muted">The report so far. It changes as you type.</p>
        <MonthReportView report={report} balanceEntered={form.bank !== ''} />
      </section>
    </form>
  )
}
