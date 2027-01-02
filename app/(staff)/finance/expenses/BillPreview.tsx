'use client'

import { useEffect, useRef, useState } from 'react'
import type { Bill } from '@/lib/expenses/billFiles'
import { formatDate, formatRupees } from '@/lib/format'

const address = (bill: Bill) => `/api/bills/${bill.id}`

// The expense a bill belongs to, shown beside it so the two can be compared.
export type BillOwner = { who: string; date: string; amount: number }

// The photo or PDF itself. Some phone browsers can't show a PDF inside a page.
function BillFile({ bill, small = false }: { bill: Bill; small?: boolean }) {
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading')
  const noPdf = bill.isPdf && navigator.pdfViewerEnabled === false
  const message = state === 'failed' ? "Couldn't load this bill. Close it and try again." : noPdf ? 'This browser can’t show a PDF here. Open it in a new tab.' : state === 'loading' ? 'Loading the bill…' : null
  return (
    <span className={`relative block w-full overflow-hidden bg-paper ${small ? 'h-52' : 'h-[62vh] border-y border-line'}`}>
      {message && <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted" role="status">{message}</span>}
      {state !== 'failed' && !noPdf && (bill.isPdf ? (
        // The small one is a little wider than its box, which hides the viewer's dark edges.
        <iframe src={`${address(bill)}#view=FitH&navpanes=0&toolbar=0`} title={bill.name} tabIndex={small ? -1 : undefined} onLoad={() => setState('shown')} className={`absolute inset-y-0 h-full ${small ? '-left-3 w-[calc(100%+1.5rem)]' : 'left-0 w-full'}`} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a private file, which next/image can't fetch
        <img src={address(bill)} alt={bill.name} onLoad={() => setState('shown')} onError={() => setState('failed')} className="absolute inset-0 h-full w-full object-contain" />
      ))}
    </span>
  )
}

const WIDTH = 256
const HEIGHT = 250
// So passing over a link doesn't load its file.
const WAIT = 200

// Pointing at it shows a small preview with the file's name. Pressing it opens
// the window, and a new tab still works with the browser's own shortcuts.
export function BillLink({ bill, onOpen, className = '', children }: { bill: Bill; onOpen: () => void; className?: string; children: React.ReactNode }) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const hide = () => {
    clearTimeout(timer.current)
    setAt(null)
  }
  const show = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return
    const box = event.currentTarget.getBoundingClientRect()
    clearTimeout(timer.current)
    // Beside the link, or its table cell, so the name of its entry stays readable.
    const edge = (event.currentTarget.closest('td')?.getBoundingClientRect() ?? box).right
    const beside = edge + 12 + WIDTH + 8 <= window.innerWidth
    timer.current = setTimeout(() => setAt({
      left: beside ? edge + 12 : Math.max(8, window.innerWidth - WIDTH - 8),
      top: beside ? Math.max(8, Math.min(box.top - HEIGHT / 2, window.innerHeight - HEIGHT - 8)) : box.top > HEIGHT + 14 ? box.top - HEIGHT - 6 : box.bottom + 6,
    }), WAIT)
  }

  return (
    <>
      <a
        href={address(bill)} target="_blank" rel="noreferrer" className={className} aria-label={`Open ${bill.name}`} onPointerEnter={show} onPointerLeave={hide}
        onClick={(event) => {
          hide()
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          event.preventDefault()
          onOpen()
        }}
      >
        {children}
      </a>
      {at && (
        <span aria-hidden className="pointer-events-none fixed z-50 block overflow-hidden rounded-lg border border-line bg-white shadow-lg" style={{ ...at, width: WIDTH }}>
          <BillFile bill={bill} small />
          <span className="block truncate border-t border-line px-3 py-2 text-xs font-medium text-ink">{bill.name}</span>
        </span>
      )}
    </>
  )
}

// A larger look, under what was entered for it. The expense's other bills are
// one press or arrow key away.
export function BillWindow({ bills, start, owner, onClose }: { bills: Bill[]; start: number; owner?: BillOwner; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [at, setAt] = useState(start)
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])
  const bill = bills[at] ?? bills[0]
  if (!bill) return null
  const go = (to: number) => { if (bills[to]) setAt(to) }

  return (
    <dialog
      ref={dialog} className="modal-dialog modal-bill" aria-label={bill.name} onClose={onClose}
      onClick={(event) => { if (event.target === dialog.current) dialog.current.close() }}
      onKeyDown={(event) => { if (event.key === 'ArrowLeft') go(at - 1); if (event.key === 'ArrowRight') go(at + 1) }}
    >
      <div className="flex items-start gap-2 py-3 pl-4 pr-2 sm:gap-3 sm:pl-5 sm:pr-3">
        <div className="min-w-0 flex-1 py-1">
          {owner && (
            <p className="flex flex-wrap items-baseline justify-between gap-x-4 font-semibold text-ink">
              <span className="min-w-0 [overflow-wrap:anywhere]">{owner.who}</span>
              <span className="whitespace-nowrap tabular-nums">{formatRupees(owner.amount)}</span>
            </p>
          )}
          <p className="flex justify-between gap-x-4 text-sm text-muted">
            <span className="min-w-0 truncate">{bill.name}</span>
            {owner && <span className="whitespace-nowrap">{formatDate(owner.date)}</span>}
          </p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="flex size-10 shrink-0 items-center justify-center rounded-full text-ink-soft hover:bg-paper hover:text-ink">
          <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
      </div>
      <BillFile key={bill.id} bill={bill} />
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm sm:px-5">
        <a href={address(bill)} target="_blank" rel="noreferrer" className="text-link py-1.5">Open in a new tab</a>
        {bills.length > 1 && (
          <span className="flex items-center gap-1 text-muted">
            <button type="button" className="btn-outline px-3! py-1.5!" disabled={at === 0} onClick={() => go(at - 1)}>Previous</button>
            <span className="px-1 tabular-nums sm:px-2">{at + 1} of {bills.length}</span>
            <button type="button" className="btn-outline px-3! py-1.5!" disabled={at === bills.length - 1} onClick={() => go(at + 1)}>Next</button>
          </span>
        )}
      </div>
    </dialog>
  )
}
