'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { setCodeUsed } from '@/lib/offers/offerActions'
import { formatDate } from '@/lib/format'
import { lastDay } from '@/lib/nepalTime'

export type Code = { id: string; code: string; covers: string; orderId: string; orderNumber: string | null; customer: string; sentAt: string; endsAt: string; usedAt: string | null; ended: boolean; cancelled: boolean }

const plain = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function CodeList({ codes }: { codes: Code[] }) {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const wanted = plain(search)
  const shown = codes.filter((c) => !wanted || plain(c.code).includes(wanted) || plain(c.customer).includes(wanted) || c.orderNumber === search.trim())
  const used = codes.filter((c) => c.usedAt).length

  function save(id: string, on: boolean) {
    startSaving(async () => {
      setError(await setCodeUsed(id, on).catch(() => "Couldn't reach the server. Reload to see whether it was saved."))
      router.refresh()
    })
  }

  function state(c: Code) {
    if (c.usedAt) return <span className="text-muted">Used {formatDate(c.usedAt)}</span>
    if (c.ended) return <span className="text-negative">Ended {formatDate(lastDay(c.endsAt))}</span>
    if (c.cancelled) return <span className="text-negative">Cancelled<span className="block text-xs text-muted">Order returned or cancelled</span></span>
    return <span className="text-positive">Ready to use<span className="block text-xs text-muted">Until {formatDate(lastDay(c.endsAt))}</span></span>
  }

  if (codes.length === 0) return <p className="card text-ink-soft">No codes yet. The first one is made when a Delivered email goes out.</p>
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <label className="field-label w-full max-w-xs">
          Code, customer or order number
          <input className="field-input mt-1" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="BEE-" autoComplete="off" />
        </label>
        <p className="text-sm text-muted">{used} of {codes.length} used</p>
      </div>
      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      {shown.length === 0 ? (
        <p className="card text-ink-soft">No code matches. Check the letters, or ask the customer for the screenshot again.</p>
      ) : (
        <div className="table-shell">
          <table>
            <thead>
              <tr><th>Code</th><th className="max-md:hidden">Customer</th><th className="max-md:hidden">Order</th><th>State</th><th><span className="sr-only">Mark it</span></th></tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <td className="whitespace-nowrap font-semibold tabular-nums text-ink">{c.code}<span className="block whitespace-normal text-xs font-normal text-ink-soft">{c.covers}</span><span className="block whitespace-normal text-xs font-normal text-muted md:hidden">{c.customer}, <Link className="text-link" href={`/orders/${c.orderId}`}>#{c.orderNumber}</Link></span></td>
                  <td className="text-ink max-md:hidden">{c.customer}</td>
                  <td className="max-md:hidden"><Link className="text-link" href={`/orders/${c.orderId}`}>#{c.orderNumber}</Link></td>
                  <td>{state(c)}</td>
                  <td className="text-right">
                    {c.usedAt ? (
                      <button type="button" className="text-link text-sm" disabled={saving} onClick={() => save(c.id, false)}>Undo</button>
                    ) : !c.ended && !c.cancelled && (
                      <button type="button" className="btn-outline whitespace-nowrap" disabled={saving} onClick={() => save(c.id, true)}>Mark used</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
