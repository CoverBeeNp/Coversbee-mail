'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveRepayment } from '@/lib/expenses/repayments'
import { formatDate, formatRupees } from '@/lib/format'

export type OwedExpense = { id: string; paidBy: string; paidTo: string | null; amount: number; date: string }

// What the business still has to pay back to whoever covered it.
export function OwedBackCard({ items, totals, today }: { items: OwedExpense[]; totals: { name: string; amount: number }[]; today: string }) {
  return (
    <section className="table-shell">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-semibold text-ink">To pay back</h2>
        <p className="text-sm text-muted">{totals.map((t) => `${t.name} ${formatRupees(t.amount)}`).join(', ')}. These already count as expenses, so don&apos;t add them again when you pay.</p>
      </div>
      <ul className="divide-y divide-line">
        {items.map((item) => <OwedRow key={item.id} item={item} today={today} />)}
      </ul>
    </section>
  )
}

function OwedRow({ item, today }: { item: OwedExpense; today: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState(today)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const what = `${item.paidTo ?? 'Expense'}, ${formatDate(item.date)}`

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const problem = await saveRepayment(item.id, true, day)
      if (problem) setError(problem)
      else router.refresh()
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <p className="text-ink">
        <span className="font-semibold tabular-nums">{formatRupees(item.amount)}</span> to {item.paidBy}
        <span className="block text-xs text-muted">{what}</span>
      </p>
      {open ? (
        <form onSubmit={save} className="flex flex-wrap items-end gap-2">
          <label className="field-label mb-0">
            Paid back on
            <input type="date" className="field-input mt-1" value={day} onChange={(e) => setDay(e.target.value)} required />
          </label>
          <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
          <button type="button" className="btn-outline" onClick={() => setOpen(false)} disabled={pending}>Cancel</button>
        </form>
      ) : (
        <button type="button" className="btn-outline" onClick={() => setOpen(true)} aria-label={`Mark ${what} as paid back`}>Mark as paid back</button>
      )}
      {error && <p className="alert-error w-full" role="alert">{error}</p>}
    </li>
  )
}
