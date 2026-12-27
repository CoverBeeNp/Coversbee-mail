'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveSalesTarget, type SalesTarget } from '@/lib/targets/salesTarget'
import { targetPace } from '@/lib/targets/targetPace'
import { formatMonthLong, formatPercent, formatRupees } from '@/lib/format'

const rupees = (value: number) => formatRupees(Math.round(value))

// This month's sales against the target, and what each day left has to bring in.
export function TargetCard({ target, soFar, lastMonth, today }: { target: SalesTarget | null; soFar: number; lastMonth: number; today: string }) {
  const [editing, setEditing] = useState(false)
  const month = today.slice(0, 7)
  const amount = target?.amount ?? 0
  return (
    <section className="card">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-semibold text-ink">Sales target</h2>
        {amount > 0 && !editing && <button type="button" className="text-link text-sm" onClick={() => setEditing(true)}>Change</button>}
      </div>
      {editing ? (
        <TargetForm amount={amount} lastMonth={lastMonth} onDone={() => setEditing(false)} />
      ) : amount > 0 ? (
        <Progress amount={amount} soFar={soFar} today={today} carriedFrom={target!.setIn < month ? target!.setIn : null} />
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">Set what you want to sell in a month, and see each day whether you&apos;re on pace.</p>
          <button type="button" className="btn-outline mt-3" onClick={() => setEditing(true)}>Set a target</button>
        </>
      )}
    </section>
  )
}

function Progress({ amount, soFar, today, carriedFrom }: { amount: number; soFar: number; today: string; carriedFrom: string | null }) {
  const pace = targetPace(amount, soFar, today)
  const days = pace.daysLeft === 1 ? 'today, the last day' : `for the ${pace.daysLeft} days left, today included`
  return (
    <div className="mt-2 text-sm">
      <p className="text-ink-soft"><span className="text-xl font-bold tabular-nums text-ink">{rupees(soFar)}</span> of {rupees(amount)}</p>
      <div
        role="progressbar"
        aria-label="Sales so far against the target"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(100, Math.floor(pace.percent))}
        className="relative mt-3 h-3 rounded bg-line"
      >
        <div className="h-full rounded bg-gold" style={{ width: `${Math.min(100, pace.percent)}%` }} />
        {pace.state !== 'reached' && pace.expected > 0 && <span aria-hidden className="absolute -bottom-1 -top-1 w-0.5 bg-ink" style={{ left: `${(pace.expected / amount) * 100}%` }} />}
      </div>
      <p className="mt-3 text-ink-soft">
        {pace.state === 'reached' ? (
          <><span className="font-semibold text-positive">Target reached</span>{soFar > amount && `, ${rupees(soFar - amount)} over`}.</>
        ) : (
          <>
            {pace.state === 'on_pace'
              ? <span className="font-semibold text-positive">On pace</span>
              : <><span className="font-semibold text-negative">{rupees(pace.expected - soFar)} behind</span> an even pace</>}
            , {formatPercent(pace.percent)} there.
          </>
        )}
      </p>
      {pace.state !== 'reached' && (
        <p className="mt-1 text-ink-soft">
          Needs <span className="font-semibold text-ink">{rupees(pace.perDay)}</span> {pace.daysLeft === 1 ? '' : 'a day '}{days}. The average so far is {rupees(pace.averagePerDay)} a day.
        </p>
      )}
      {carriedFrom && <p className="mt-2 text-xs text-muted">Carried over from {formatMonthLong(carriedFrom)}.</p>}
    </div>
  )
}

function TargetForm({ amount, lastMonth, onDone }: { amount: number; lastMonth: number; onDone: () => void }) {
  const router = useRouter()
  const [value, setValue] = useState(amount > 0 ? String(amount) : '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const problem = await saveSalesTarget(Number(value))
      if (problem) setError(problem)
      else {
        router.refresh()
        onDone()
      }
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-2 space-y-3">
      <div>
        <label className="field-label" htmlFor="salesTarget">Sales for the month (Rs)</label>
        <input id="salesTarget" type="number" min="0" step="1" inputMode="numeric" className="field-input" value={value} onChange={(e) => setValue(e.target.value)} required autoFocus />
        <p className="mt-1 text-xs text-muted">
          {lastMonth > 0 && `Last month came to ${rupees(lastMonth)}. `}Later months use this too until you change it.{amount > 0 && ' Enter 0 to stop using a target.'}
        </p>
      </div>
      <div className="flex gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-outline" onClick={onDone} disabled={pending}>Cancel</button>
      </div>
      {error && <p className="alert-error" role="alert">{error}</p>}
    </form>
  )
}
