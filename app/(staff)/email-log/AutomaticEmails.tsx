'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { setAutomaticEmail } from '@/lib/offers/offerActions'
import { formatNepalTime } from '@/lib/format'
import type { OfferTemplate } from '@/lib/offers/offers'
import { Modal } from '../finance/Modal'

export type AutomaticEmail = { template: OfferTemplate; label: string; when: string; onSince: string | null; subject: string; html: string }

export function AutomaticEmails({ emails, note }: { emails: AutomaticEmail[]; note: string }) {
  const router = useRouter()
  const [asking, setAsking] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  function save(template: string, on: boolean) {
    startSaving(async () => {
      const problem = await setAutomaticEmail(template, on).catch(() => "Couldn't reach the server. Reload to see whether it was saved.")
      setError(problem)
      setAsking(null)
      if (!problem) router.refresh()
    })
  }

  return (
    <section className="card">
      <h2 className="font-semibold text-ink">Emails sent by the app</h2>
      <p className="text-sm text-muted">{note}</p>
      <ul className="mt-3 divide-y divide-line">
        {emails.map(({ template, label, when, onSince, subject, html }) => (
          <li key={template} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
            <div className="min-w-0 flex-1 basis-64 text-sm">
              <p className="font-medium text-ink">{label} <span className={onSince ? 'text-positive' : 'text-muted'}>{onSince ? 'On' : 'Off'}</span></p>
              <p className="text-muted">{when}{onSince && `. On since ${formatNepalTime(onSince)}`}</p>
              {asking === template && <p className="mt-2 text-ink-soft">Customers will be emailed with nobody checking first. {template === 'eight_weeks' ? 'Customers already past 8 weeks are left out. Email those from Retain Customer.' : 'Orders from before now are left out.'}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <Modal triggerLabel="See the email" triggerClassName="btn-outline" title={subject}>
                <iframe title={`${label} email`} srcDoc={html} sandbox="" className="h-[65vh] w-full rounded-lg border border-line bg-white" />
              </Modal>
              {onSince ? (
                <button type="button" className="btn-outline" disabled={saving} onClick={() => save(template, false)}>Turn off</button>
              ) : asking === template ? (
                <>
                  <button type="button" className="btn-gold" disabled={saving} onClick={() => save(template, true)}>{saving ? 'Saving…' : 'Yes, turn on'}</button>
                  <button type="button" className="btn-outline" disabled={saving} onClick={() => setAsking(null)}>Cancel</button>
                </>
              ) : (
                <button type="button" className="btn-gold" onClick={() => setAsking(template)}>Turn on</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="alert-error mt-2">{error}</p>}
    </section>
  )
}
