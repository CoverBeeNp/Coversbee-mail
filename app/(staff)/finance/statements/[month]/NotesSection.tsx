'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { saveNotes } from '@/lib/statements/statements'
import { ReportSection } from '../ReportSheet'

// The month's notes, on the sheet. They can change after the month is closed.
export function NotesSection({ month, notes }: { month: string; notes: string }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(notes)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      const problem = await saveNotes(month, text)
      if (problem) return setError(problem)
      setEditing(false)
      router.refresh()
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className={`mt-10 ${notes ? '' : 'print:hidden'}`}>
      <ReportSection title="Notes and plans">
        {editing ? (
          <form onSubmit={save} className="space-y-3 print:hidden">
            <textarea aria-label="Notes and plans" rows={6} maxLength={5000} className="field-input" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
            {error && <p className="alert-error" role="alert">{error}</p>}
            <div className="flex gap-2">
              <button type="submit" className="btn-primary" disabled={pending}>{pending ? 'Saving…' : 'Save notes'}</button>
              <button type="button" className="btn-outline" disabled={pending} onClick={() => { setEditing(false); setError(null) }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            {notes ? <p className="max-w-prose whitespace-pre-line text-ink-soft">{notes}</p> : <p className="text-sm text-muted">What went well, what to change, and what to launch next.</p>}
            <button type="button" className="btn-outline mt-3 print:hidden" onClick={() => { setText(notes); setEditing(true) }}>{notes ? 'Edit notes' : 'Add notes'}</button>
          </>
        )}
      </ReportSection>
    </div>
  )
}
