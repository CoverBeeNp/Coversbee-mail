'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { formatNepali, toNepali } from '@/lib/nepaliCalendar'
import { removeEvent, saveEvent } from '@/lib/planner/eventActions'
import type { PlannerEvent } from '@/lib/planner/events'
import { useModalClose } from '../finance/Modal'

function NepaliDay({ day }: { day: string }) {
  const nepali = day ? toNepali(day) : null
  return <p className="mt-1 min-h-4 text-xs text-muted">{nepali && `${formatNepali(nepali)} ${nepali.year}`}</p>
}

export function EventForm({ existing }: { existing?: PlannerEvent }) {
  const router = useRouter()
  const closeModal = useModalClose()
  const id = useId()
  const [name, setName] = useState(existing?.name ?? '')
  const [startsOn, setStartsOn] = useState(existing?.startsOn ?? '')
  const [endsOn, setEndsOn] = useState(existing && existing.endsOn !== existing.startsOn ? existing.endsOn : '')
  const [toConfirm, setToConfirm] = useState(existing?.toConfirm ?? false)
  const [note, setNote] = useState(existing?.note ?? '')
  const [removing, setRemoving] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<string | null>) {
    setPending(true)
    setError(null)
    try {
      const problem = await action()
      if (problem) return setError(problem)
      if (!existing) {
        setName('')
        setStartsOn('')
        setEndsOn('')
        setToConfirm(false)
        setNote('')
      }
      closeModal()
      router.refresh()
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className="space-y-4 text-left"
      onSubmit={(event) => {
        event.preventDefault()
        void run(() => saveEvent(existing?.id ?? null, { name, startsOn, endsOn: endsOn || startsOn, toConfirm, note }))
      }}
    >
      <div>
        <label className="field-label" htmlFor={`${id}name`}>Name</label>
        <input id={`${id}name`} className="field-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor={`${id}start`}>Day</label>
          <input id={`${id}start`} type="date" className="field-input" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} required />
          <NepaliDay day={startsOn} />
        </div>
        <div>
          <label className="field-label" htmlFor={`${id}end`}>Last day (if longer)</label>
          <input id={`${id}end`} type="date" className="field-input" value={endsOn} min={startsOn || undefined} onChange={(e) => setEndsOn(e.target.value)} />
          <NepaliDay day={endsOn} />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor={`${id}note`}>Note (optional)</label>
        <input id={`${id}note`} className="field-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      </div>
      <label className="flex items-center gap-2 text-sm text-ink-soft">
        <input type="checkbox" checked={toConfirm} onChange={(e) => setToConfirm(e.target.checked)} className="size-4 accent-ink" />
        The date still needs confirming
      </label>
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="submit" className="btn-primary" disabled={pending}>{existing ? 'Save changes' : 'Add event'}</button>
        {existing && (removing
          ? <button type="button" className="cursor-pointer text-sm font-semibold text-negative disabled:opacity-50" disabled={pending} onClick={() => void run(() => removeEvent(existing.id))}>Yes, remove {existing.name}</button>
          : <button type="button" className="text-link cursor-pointer text-sm" onClick={() => setRemoving(true)}>Remove event</button>)}
      </div>
    </form>
  )
}
