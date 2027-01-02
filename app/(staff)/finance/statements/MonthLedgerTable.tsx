'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { LedgerMonth } from '@/lib/statements/ledger'
import { previousMonthKey } from '@/lib/statements/monthKey'
import { saveMonthEndBalance } from '@/lib/statements/statements'
import { formatDate, formatMonthLong, formatRupees } from '@/lib/format'
import { gapText } from './gapText'

const COLUMNS = 6
const MONTHS_WITHOUT_BALANCES = 6

type CurrentMonth = { month: string; balance: number; updatedAt: string; dataLeft: number }

function money(value: number | null): string {
  return value === null ? '—' : formatRupees(Math.round(value))
}

// Newest first. Each ended month takes its balance in place.
export function MonthLedgerTable({ rows, closed, toClose, current }: { rows: LedgerMonth[]; closed: string[]; toClose: string; current: CurrentMonth }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [earlier, setEarlier] = useState(false)
  // Months before the first balance have nothing to compare, so they start hidden.
  const first = rows.findIndex((row) => row.endBalance !== null)
  const hidden = first === -1 ? Math.max(0, rows.length - MONTHS_WITHOUT_BALANCES) : first
  const listed = earlier ? rows : rows.slice(hidden)
  const compared = rows.filter((row) => row.difference !== null)
  const matching = compared.filter((row) => row.matches).length
  const widest = Math.max(0, ...compared.map((row) => Math.abs(row.difference!)))
  return (
    <section className="table-shell">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-semibold text-ink">Month by month</h2>
        {compared.length > 0 && <p className="text-sm text-muted">The bank agrees with our data in {matching} of the {compared.length} {compared.length === 1 ? 'month' : 'months'} compared.</p>}
      </div>
      <table>
        <thead>
          <tr>
            <th>Month</th>
            <th className="num">Bank<span className="max-md:hidden"> at month end</span></th>
            <th className="num max-md:hidden">Change</th>
            <th className="num max-md:hidden">Our data</th>
            <th>Gap</th>
            <th className="max-md:hidden"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          <tr className="bg-paper">
            <td className="text-ink">{formatMonthLong(current.month)}<span className="block text-xs text-muted">Not ended yet</span></td>
            <td className="num text-ink-soft">{money(current.balance)}<span className="block text-xs text-muted">as of {formatDate(current.updatedAt)}</span></td>
            <td className="num text-muted max-md:hidden">—</td>
            <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{money(current.dataLeft)}<span className="block text-xs text-muted">so far</span></td>
            <td className="text-sm text-muted">After it ends</td>
            <td className="max-md:hidden" />
          </tr>
          {[...listed].reverse().map((row) =>
            editing === row.month ? (
              <tr key={row.month}>
                <td colSpan={COLUMNS}><BalanceForm row={row} onDone={() => setEditing(null)} /></td>
              </tr>
            ) : (
              <LedgerRow key={row.month} row={row} widest={widest} closed={closed.includes(row.month)} closeNext={row.month === toClose} onEdit={() => setEditing(row.month)} />
            )
          )}
        </tbody>
      </table>
      {hidden > 0 && (
        <div className="border-t border-line px-4 py-3">
          <button type="button" className="text-link text-sm" onClick={() => setEarlier((on) => !on)}>
            {earlier ? 'Hide earlier months' : `Show ${hidden} earlier ${hidden === 1 ? 'month' : 'months'} without a balance`}
          </button>
        </div>
      )}
    </section>
  )
}

function LedgerRow({ row, widest, closed, closeNext, onEdit }: { row: LedgerMonth; widest: number; closed: boolean; closeNext: boolean; onEdit: () => void }) {
  const name = formatMonthLong(row.month)
  const actions = (
    <span className="flex gap-4 whitespace-nowrap md:justify-end">
      {row.endBalance !== null && !closed && <button type="button" className="text-link" onClick={onEdit} aria-label={`Edit the balance for ${name}`}>Edit</button>}
      {row.endBalance !== null && <Link className="text-link" href={`/finance/statements/${row.month}`} aria-label={`Open the ${name} ${closed ? 'report' : 'statement'}`}>{closed ? 'Report' : 'Statement'}</Link>}
    </span>
  )
  return (
    <tr>
      <td className="text-ink">
        {name}
        {row.outOfDate && <Link className="text-link block text-xs" href={`/finance/statements/${row.month}`}>Figures changed since. Update them</Link>}
        <span className="mt-0.5 block text-xs text-muted md:hidden">Our data <span className="whitespace-nowrap">{money(row.dataLeft)}</span></span>
        {row.change !== null && <span className="block text-xs text-muted md:hidden">Bank changed <span className="whitespace-nowrap">{money(row.change)}</span></span>}
        <span className="mt-1 block md:hidden">{actions}</span>
      </td>
      <td className="num whitespace-nowrap">
        {row.endBalance === null
          ? closeNext
            ? <Link className="text-link" href={`/finance/statements/${row.month}/close`} aria-label={`Close ${name}`}>Close month</Link>
            : <button type="button" className="text-link" onClick={onEdit} aria-label={`Add the balance for ${name}`}>Add balance</button>
          : <span className="font-semibold text-ink">{money(row.endBalance)}</span>}
        {row.endBalance !== null && row.adsOwed > 0 && <span className="block whitespace-normal text-xs text-muted">after {money(row.adsOwed)} of ads owed</span>}
      </td>
      <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{money(row.change)}</td>
      <td className="num whitespace-nowrap text-ink-soft max-md:hidden">
        {money(row.dataLeft)}
        {row.paidByOthers > 0 && <span className="block text-xs text-muted">{money(row.paidByOthers)} paid by others left out</span>}
        {row.paidBack > 0 && <span className="block text-xs text-muted">{money(row.paidBack)} paid back counted</span>}
      </td>
      <td className="text-sm">
        {row.difference !== null
          ? row.matches
            ? <><span className="badge-success">Matches</span><span className="mt-0.5 block text-xs text-muted max-md:hidden">{gapText(row.difference)}</span></>
            : <span className={row.difference < 0 ? 'text-negative' : 'text-ink-soft'}><span className="whitespace-nowrap md:hidden">{money(row.difference)}</span><span className="max-md:hidden">{gapText(row.difference)}</span><GapBar difference={row.difference} widest={widest} /></span>
          : <span className="text-muted max-md:block max-md:max-w-20 max-md:whitespace-normal">{row.endBalance === null ? '—' : `Needs ${formatMonthLong(previousMonthKey(row.month))}`}</span>}
      </td>
      <td className="max-md:hidden">{actions}</td>
    </tr>
  )
}

// Left of the middle: less in the bank than our data says. Right: more.
function GapBar({ difference, widest }: { difference: number; widest: number }) {
  const width = `${widest > 0 ? Math.max(2, (Math.abs(difference) / widest) * 50) : 0}%`
  return (
    <span aria-hidden className="relative mt-1.5 block h-1.5 w-36 rounded-full bg-line/60 max-md:hidden">
      <span className={`absolute inset-y-0 ${difference < 0 ? 'right-1/2 rounded-l-full bg-negative' : 'left-1/2 rounded-r-full bg-muted'}`} style={{ width }} />
      <span className="absolute -inset-y-0.5 left-1/2 w-px bg-ink" />
    </span>
  )
}

function BalanceForm({ row, onDone }: { row: LedgerMonth; onDone: () => void }) {
  const router = useRouter()
  const isNew = row.endBalance === null
  const [balance, setBalance] = useState(isNew ? '' : String(row.savedBalance))
  const [returns, setReturns] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const problem = await saveMonthEndBalance(row.month, Number(balance), Number(returns || 0))
      router.refresh()
      if (problem) setError(problem)
      else onDone()
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 whitespace-normal py-1">
      <p className="font-semibold text-ink">{formatMonthLong(row.month)}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="field-label mb-0 w-full sm:w-64">
          Balance at month end, NCM and Fonepay included (Rs)
          <input type="number" step="0.01" className="field-input mt-1" value={balance} onChange={(e) => setBalance(e.target.value)} required autoFocus />
        </label>
        {isNew && (
          <label className="field-label mb-0 w-full sm:w-64">
            Returns not in Expenses (Rs), if any
            <input type="number" step="0.01" min="0" className="field-input mt-1" value={returns} onChange={(e) => setReturns(e.target.value)} />
          </label>
        )}
        <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-outline" onClick={onDone} disabled={pending}>Cancel</button>
      </div>
      {row.adsOwed > 0 && <p className="text-sm text-muted">Type it before taking off ads. {money(row.adsOwed)} of ads still to pay back is taken off for you.</p>}
      {error && <p className="alert-error" role="alert">{error}</p>}
    </form>
  )
}
