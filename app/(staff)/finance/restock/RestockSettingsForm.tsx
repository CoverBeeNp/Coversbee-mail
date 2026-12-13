'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveRestockSettings } from '@/lib/restock/settings'
import type { RestockSettings } from '@/lib/restock/restock'

const FIELDS: { key: keyof RestockSettings; label: string; help: string }[] = [
  { key: 'lead_weeks', label: 'Lead time', help: 'From ordering to having the stock: 3 by air, about 9 by road' },
  { key: 'cover_weeks', label: 'Cover', help: 'Weeks of sales each order should last' },
  { key: 'safety_weeks', label: 'Safety', help: 'Extra weeks held for a busy spell' },
]

export function RestockSettingsForm({ settings }: { settings: RestockSettings }) {
  const router = useRouter()
  const [values, setValues] = useState<Record<keyof RestockSettings, string>>({
    lead_weeks: String(settings.lead_weeks),
    cover_weeks: String(settings.cover_weeks),
    safety_weeks: String(settings.safety_weeks),
  })
  const [message, setMessage] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const changed = FIELDS.some(({ key }) => Number(values[key]) !== settings[key])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setMessage(null)
    startTransition(async () => {
      const error = await saveRestockSettings({
        lead_weeks: Number(values.lead_weeks),
        cover_weeks: Number(values.cover_weeks),
        safety_weeks: Number(values.safety_weeks),
      })
      if (error) setMessage(error)
      else {
        setMessage('Saved. Suggestions now use these weeks.')
        router.refresh()
      }
    })
  }

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h2 className="font-semibold">Plan around</h2>
      <div className="flex flex-wrap items-end gap-4">
        {FIELDS.map(({ key, label, help }) => (
          <label key={key} className="block w-44 text-sm">
            <span className="text-ink">{label} (weeks)</span>
            <input
              type="number"
              min={0}
              max={52}
              step={0.5}
              className="field-input mt-1"
              value={values[key]}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
            />
            <span className="mt-1 block text-xs text-muted">{help}</span>
          </label>
        ))}
        <button type="submit" className="btn-primary mb-5" disabled={pending || !changed}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      </div>
      {message && <p className="text-sm text-ink-soft" role="status">{message}</p>}
    </form>
  )
}
