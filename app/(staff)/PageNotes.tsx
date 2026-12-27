'use client'

import { useId, useRef } from 'react'

// The rules behind a page's figures, opened from the icon beside its title and
// said the same way everywhere. Pass numbers from the code or the database, so
// the words can't drift from the sums.
export function PageNotes({ notes }: { notes: React.ReactNode[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const close = () => dialogRef.current?.close()
  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-label="How these figures are worked out"
        title="How these figures are worked out"
        className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-gold/25 hover:text-ink print:hidden"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="10" cy="10" r="7.5" />
          <path d="M10 9.25v4.25" />
          <circle cx="10" cy="6.5" r="0.6" fill="currentColor" />
        </svg>
      </button>
      {/* A click on the dialog itself, outside its content, is on the backdrop. */}
      <dialog ref={dialogRef} aria-labelledby={titleId} className="modal-dialog modal-wide" onClick={(event) => { if (event.target === event.currentTarget) close() }}>
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-lg font-bold text-ink">How these figures are worked out</h2>
            <button type="button" onClick={close} className="text-link text-sm">Close</button>
          </div>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm text-ink-soft marker:text-gold-dark">
            {notes.map((note, i) => <li key={i}>{note}</li>)}
          </ul>
        </div>
      </dialog>
    </>
  )
}
