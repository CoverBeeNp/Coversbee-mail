'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { removeBill } from '@/lib/expenses/bills'
import { BILLS_PER_EXPENSE, BILL_MAX_MB, BILL_TYPES, billProblem, type Bill } from '@/lib/expenses/billFiles'
import { uploadBill } from '@/lib/expenses/uploadBill'
import { BillLink, BillWindow } from './BillPreview'

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

// Saved bills to open, replace or remove, and files that go up when the expense is saved.
export function BillsField({ saved, files, onFiles, disabled }: { saved: Bill[]; files: File[]; onFiles: (files: File[]) => void; disabled: boolean }) {
  const router = useRouter()
  // The bill being replaced or removed.
  const [working, setWorking] = useState<{ id: string; what: 'Replacing…' | 'Removing…' } | null>(null)
  const [opened, setOpened] = useState<number | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const replacing = useRef<Bill | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function remove(bill: Bill) {
    if (!confirm(`Remove "${bill.name}"? This can’t be undone.`)) return
    setWorking({ id: bill.id, what: 'Removing…' })
    setError(await removeBill(bill.id).catch(() => "Couldn't reach the server. Try again."))
    setWorking(null)
    router.refresh()
  }

  async function replace(bill: Bill, file: File) {
    const problem = billProblem(file.name, file.type, file.size)
    if (problem) return setError(problem)
    if (!confirm(`Replace "${bill.name}" with "${file.name}"? The old one is deleted once the new one is saved.`)) return
    setWorking({ id: bill.id, what: 'Replacing…' })
    setError(await uploadBill(bill.expenseId, file, bill.id).catch(() => `"${file.name}" didn't upload. Check your connection.`))
    setWorking(null)
    router.refresh()
  }

  return (
    <div>
      <label className="field-label" htmlFor="bills">Bills (optional)</label>
      {(saved.length > 0 || files.length > 0) && (
        <ul className="mb-2 divide-y divide-line rounded-lg border border-line text-sm">
          {saved.map((bill, i) => (
            <li key={bill.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <BillLink bill={bill} className="min-w-0 truncate" onOpen={() => setOpened(i)}>{bill.name}</BillLink>
              <span className="flex shrink-0 items-center gap-3 text-muted">{working?.id === bill.id ? working.what : (
                  <>
                    <span className="max-sm:hidden">{size(bill.sizeBytes)}</span>
                    <button type="button" className="text-link disabled:opacity-50" disabled={disabled || working !== null} onClick={() => { replacing.current = bill; picker.current?.click() }} aria-label={`Replace ${bill.name}`}>Replace</button>
                    <button type="button" className="font-semibold text-negative hover:underline disabled:opacity-50" disabled={disabled || working !== null} onClick={() => remove(bill)} aria-label={`Remove ${bill.name}`}>Remove</button>
                  </>
                )}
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
      <input
        ref={picker} type="file" hidden aria-label="New file for the bill" accept={Object.keys(BILL_TYPES).join(',')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file && replacing.current) replace(replacing.current, file)
        }}
      />
      {opened !== null && <BillWindow bills={saved} start={opened} onClose={() => setOpened(null)} />}
      {error && <p className="alert-error mt-2" role="alert">{error}</p>}
    </div>
  )
}
