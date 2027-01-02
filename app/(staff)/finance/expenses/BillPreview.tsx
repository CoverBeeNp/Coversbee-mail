'use client'

import { useEffect, useRef, useState } from 'react'
import type { Bill } from '@/lib/expenses/billFiles'

const address = (bill: Bill) => `/api/bills/${bill.id}`

// The photo or PDF itself. Some phone browsers can't show a PDF inside a page.
function BillFile({ bill, small = false }: { bill: Bill; small?: boolean }) {
  const [failed, setFailed] = useState(false)
  const fill = small ? 'h-52 w-full' : 'h-[65vh] w-full'
  const message = failed ? "Couldn't load this bill." : bill.isPdf && navigator.pdfViewerEnabled === false ? 'This browser can’t show a PDF here. Open it in a new tab.' : null
  if (message) return <p className={`${fill} flex items-center justify-center bg-paper p-4 text-center text-sm text-muted`}>{message}</p>
  if (bill.isPdf) return <iframe src={`${address(bill)}#view=FitH&navpanes=0${small ? '&toolbar=0' : ''}`} title={bill.name} tabIndex={small ? -1 : undefined} className={`${fill} bg-paper`} />
  // eslint-disable-next-line @next/next/no-img-element -- a private file, which next/image can't fetch
  return <img src={address(bill)} alt={bill.name} onError={() => setFailed(true)} className={`${fill} bg-paper object-contain`} />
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
    timer.current = setTimeout(() => setAt({
      left: Math.max(8, Math.min(box.left, window.innerWidth - WIDTH - 8)),
      top: box.bottom + HEIGHT + 8 < window.innerHeight ? box.bottom + 6 : Math.max(8, box.top - HEIGHT - 6),
    }), WAIT)
  }

  return (
    <>
      <a
        href={address(bill)} target="_blank" rel="noreferrer" className={`text-link ${className}`} aria-label={`Open ${bill.name}`} onPointerEnter={show} onPointerLeave={hide}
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

// A larger look, with the expense's other bills one press away.
export function BillWindow({ bills, start, onClose }: { bills: Bill[]; start: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [at, setAt] = useState(start)
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])
  const bill = bills[at] ?? bills[0]
  if (!bill) return null

  return (
    <dialog ref={dialog} className="modal-dialog modal-wide" aria-label={bill.name} onClose={onClose} onClick={(event) => { if (event.target === dialog.current) dialog.current.close() }}>
      <div className="p-5">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="min-w-0 truncate font-semibold text-ink">{bill.name}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="shrink-0 text-muted hover:text-ink">✕</button>
        </div>
        <BillFile key={bill.id} bill={bill} />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <a href={address(bill)} target="_blank" rel="noreferrer" className="text-link">Open in a new tab</a>
          {bills.length > 1 && (
            <span className="flex items-center gap-3 text-muted">
              <button type="button" className="text-link disabled:opacity-40" disabled={at === 0} onClick={() => setAt(at - 1)}>Previous</button>
              {at + 1} of {bills.length}
              <button type="button" className="text-link disabled:opacity-40" disabled={at === bills.length - 1} onClick={() => setAt(at + 1)}>Next</button>
            </span>
          )}
        </div>
      </div>
    </dialog>
  )
}
