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

type CurrentMonth = { month: string; balance: number; updatedAt: string; dataLeft: number }

function money(value: number | null): string {
  return value === null ? '—' : formatRupees(Math.round(value))
}

// Newest first. Each ended month takes its balance in place.
export function MonthLedgerTable({ rows, current }: { rows: LedgerMonth[]; current: CurrentMonth }) {
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <section className="table-shell">
      <h2 className="border-b border-line px-4 py-3 font-semibold text-ink">Month by month</h2>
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
          {[...rows].reverse().map((row) =>
            editing === row.month ? (
              <tr key={row.month}>
                <td colSpan={COLUMNS}><BalanceForm row={row} onDone={() => setEditing(null)} /></td>
              </tr>
            ) : (
              <LedgerRow key={row.month} row={row} onEdit={() => setEditing(row.month)} />
            )
          )}
        </tbody>
      </table>
    </section>
  )
}

function LedgerRow({ row, onEdit }: { row: LedgerMonth; onEdit: () => void }) {
  const name = formatMonthLong(row.month)
  const actions = (
    <span className="flex gap-4 whitespace-nowrap md:justify-end">
      {row.endBalance !== null && <button type="button" className="text-link" onClick={onEdit} aria-label={`Edit the balance for ${name}`}>Edit</button>}
      {row.endBalance !== null && <Link className="text-link" href={`/finance/statements/${row.month}`} aria-label={`Open the ${name} statement`}>Statement</Link>}
    </span>
  )
  return (
    <tr>
      <td className="text-ink">
        {name}
        {row.outOfDate && <span className="block text-xs text-muted">Figures changed since the statement was locked</span>}
        <span className="mt-0.5 block text-xs text-muted md:hidden">Our data <span className="whitespace-nowrap">{money(row.dataLeft)}</span></span>
        {row.change !== null && <span className="block text-xs text-muted md:hidden">Bank changed <span className="whitespace-nowrap">{money(row.change)}</span></span>}
        <span className="mt-1 block md:hidden">{actions}</span>
      </td>
      <td className="num whitespace-nowrap">
        {row.endBalance === null
          ? <button type="button" className="text-link" onClick={onEdit} aria-label={`Add the balance for ${name}`}>Add balance</button>
          : <span className="font-semibold text-ink">{money(row.endBalance)}</span>}
      </td>
      <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{money(row.change)}</td>
      <td className="num whitespace-nowrap text-ink-soft max-md:hidden">{money(row.dataLeft)}</td>
      <td className="text-sm">
        {row.difference !== null
          ? row.matches
            ? <><span className="badge-success">Matches</span><span className="mt-0.5 block text-xs text-muted max-md:hidden">{gapText(row.difference)}</span></>
            : <span className={row.difference < 0 ? 'text-negative' : 'text-ink-soft'}><span className="whitespace-nowrap md:hidden">{money(row.difference)}</span><span className="max-md:hidden">{gapText(row.difference)}</span></span>
          : <span className="text-muted">{row.endBalance === null ? '—' : `Needs ${formatMonthLong(previousMonthKey(row.month))}`}</span>}
      </td>
      <td className="max-md:hidden">{actions}</td>
    </tr>
  )
}

function BalanceForm({ row, onDone }: { row: LedgerMonth; onDone: () => void }) {
  const router = useRouter()
  const isNew = row.endBalance === null
  const [balance, setBalance] = useState(isNew ? '' : String(row.endBalance))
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
          Bank balance at month end (Rs)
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
      {error && <p className="alert-error" role="alert">{error}</p>}
    </form>
  )
}
