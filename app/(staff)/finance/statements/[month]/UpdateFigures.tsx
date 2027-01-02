'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { previewUpdate, updateFigures, type UpdatePreview } from '@/lib/closing/updateFigures'
import { formatRupees } from '@/lib/format'

const rupees = (value: number) => formatRupees(Math.round(value))
const difference = (before: number, after: number) => `${after < before ? '−' : '+'}${rupees(Math.abs(after - before))}`

// Shows what the latest sales and expenses would change before saving it.
export function UpdateFigures({ month, changed }: { month: string; changed: boolean }) {
  const router = useRouter()
  const [preview, setPreview] = useState<UpdatePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, start] = useTransition()

  const run = (work: () => Promise<void>) => start(async () => {
    setError(null)
    setSaved(false)
    await work().catch(() => setError("Couldn't reach the server. Check your connection and try again."))
  })
  const check = () => run(async () => setPreview(await previewUpdate(month)))
  const save = (token: string) => run(async () => {
    const problem = await updateFigures(month, token)
    setPreview(null)
    if (problem) setError(problem)
    else {
      setSaved(true)
      router.refresh()
    }
  })

  const ready = preview && 'changes' in preview ? preview : null
  const nothing = ready?.changes.length === 0
  return (
    <section className={`print:hidden ${changed || preview || error ? 'card' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-ink-soft" role="status">
          {saved ? 'Figures updated. The version from before is kept under Earlier versions, below the report.' : nothing ? 'The report already has the latest figures.' : ready ? 'This is what the latest sales and expenses change. Your notes and bank balance stay, and the version you have now is kept.' : changed ? 'Sales or expenses for this month have changed since this was saved.' : 'Works the month out again from the latest sales and expenses. You see the changes before saving.'}
        </p>
        {!ready && <button type="button" className={changed ? 'btn-gold' : 'btn-outline'} onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Update figures'}</button>}
        {nothing && <button type="button" className="btn-outline" onClick={() => setPreview(null)}>Close</button>}
      </div>
      {ready && !nothing && (
        <>
          <table className="mt-4 w-full max-w-2xl text-sm">
            <thead>
              <tr className="border-b border-ink text-muted">
                <th scope="col" className="py-1.5 pr-3 text-left font-medium">Figure</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Now</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Updated</th>
                <th scope="col" className="py-1.5 pl-6 text-right font-medium max-sm:hidden">Change</th>
              </tr>
            </thead>
            <tbody>
              {ready.changes.map((row) => (
                <tr key={row.label} className="border-b border-line last:border-b-0">
                  <th scope="row" className="py-2 pr-3 text-left font-normal text-ink-soft">{row.label}</th>
                  <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-muted">{rupees(row.before)}</td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right font-semibold tabular-nums text-ink">{rupees(row.after)}<span className="block text-xs font-normal text-muted sm:hidden">{difference(row.before, row.after)}</span></td>
                  <td className="whitespace-nowrap py-2 pl-6 text-right tabular-nums text-ink-soft max-sm:hidden">{difference(row.before, row.after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn-gold" onClick={() => save(ready.token)} disabled={busy}>{busy ? 'Saving…' : 'Save the updated figures'}</button>
            <button type="button" className="btn-outline" onClick={() => setPreview(null)} disabled={busy}>Cancel</button>
          </div>
        </>
      )}
      {preview && 'problem' in preview && <p className="alert-error mt-3" role="alert">{preview.problem}</p>}
      {error && <p className="alert-error mt-3" role="alert">{error}</p>}
    </section>
  )
}
