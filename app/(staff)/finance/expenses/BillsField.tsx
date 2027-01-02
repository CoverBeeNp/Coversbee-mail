'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { removeBill } from '@/lib/expenses/bills'
import { BILLS_PER_EXPENSE, BILL_MAX_MB, BILL_TYPES, billProblem, type Bill } from '@/lib/expenses/billFiles'

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

// Saved bills to open or remove, and files that go up when the expense is saved.
export function BillsField({ saved, files, onFiles, disabled }: { saved: Bill[]; files: File[]; onFiles: (files: File[]) => void; disabled: boolean }) {
  const router = useRouter()
  const [removing, setRemoving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function remove(bill: Bill) {
    if (!confirm(`Remove "${bill.name}"? This can’t be undone.`)) return
    setRemoving(bill.id)
    setError(await removeBill(bill.id).catch(() => "Couldn't reach the server. Try again."))
    setRemoving(null)
    router.refresh()
  }

  return (
    <div>
      <label className="field-label" htmlFor="bills">Bills (optional)</label>
      {(saved.length > 0 || files.length > 0) && (
        <ul className="mb-2 divide-y divide-line rounded-lg border border-line text-sm">
          {saved.map((bill) => (
            <li key={bill.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <a href={`/api/bills/${bill.id}`} target="_blank" rel="noreferrer" className="text-link min-w-0 truncate">{bill.name}</a>
              <span className="flex shrink-0 items-center gap-3 text-muted">{size(bill.sizeBytes)}
                <button type="button" className="font-semibold text-negative hover:underline disabled:opacity-50" disabled={disabled || removing === bill.id} onClick={() => remove(bill)} aria-label={`Remove ${bill.name}`}>{removing === bill.id ? 'Removing…' : 'Remove'}</button>
              </span>
            </li>
          ))}
          {files.map((file, i) => (
            <li key={`${file.name}${file.lastModified}${i}`} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate text-ink">{file.name}</span>
              <span className="flex shrink-0 items-center gap-3 text-muted">{disabled ? 'Saving…' : 'Not saved yet'}
                <button type="button" className="font-semibold text-negative hover:underline disabled:opacity-50" disabled={disabled} onClick={() => onFiles(files.filter((_, n) => n !== i))} aria-label={`Leave out ${file.name}`}>Leave out</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <input
        id="bills" type="file" multiple accept={Object.keys(BILL_TYPES).join(',')} className="field-input" disabled={disabled || saved.length + files.length >= BILLS_PER_EXPENSE}
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])]
          const problems = picked.map((file) => billProblem(file.name, file.type, file.size))
          setError(problems.filter(Boolean).join(' ') || null)
          onFiles([...files, ...picked.filter((_, i) => !problems[i])].slice(0, BILLS_PER_EXPENSE - saved.length))
          // So the same file can be picked again after leaving it out.
          e.target.value = ''
        }}
      />
      <p className="mt-1 text-xs text-muted">Photos or PDFs, up to {BILL_MAX_MB} MB each and {BILLS_PER_EXPENSE} for an expense. They are saved with the expense.</p>
      {error && <p className="alert-error mt-2" role="alert">{error}</p>}
    </div>
  )
}
