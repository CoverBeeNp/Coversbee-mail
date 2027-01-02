'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { removeBill } from '@/lib/expenses/bills'
import { BILLS_PER_EXPENSE, BILL_MAX_MB, BILL_TYPES, billProblem, type Bill } from '@/lib/expenses/billFiles'
import { uploadBill } from '@/lib/expenses/uploadBill'
import { BillLink, BillWindow, type BillOwner } from './BillPreview'

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

// Saved bills to open, replace or remove, and files that go up when the expense is saved.
export function BillsField({ saved, owner, files, onFiles, disabled }: { saved: Bill[]; owner?: BillOwner; files: File[]; onFiles: (files: File[]) => void; disabled: boolean }) {
  const router = useRouter()
  // The bill being replaced or removed.
  const [working, setWorking] = useState<{ id: string; what: 'Replacing…' | 'Removing…' } | null>(null)
  const [opened, setOpened] = useState<number | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const replacing = useRef<Bill | null>(null)
  const [error, setError] = useState<string | null>(null)

  const full = saved.length + files.length >= BILLS_PER_EXPENSE
  const locked = disabled || full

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
    <div role="group" aria-labelledby="bills-label">
      <p className="field-label" id="bills-label">Bills (optional)</p>
      {(saved.length > 0 || files.length > 0) && (
        <ul className="mb-2 divide-y divide-line rounded-lg border border-line text-sm">
          {saved.map((bill, i) => (
            <li key={bill.id} className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-2 sm:flex-nowrap">
              <BillLink bill={bill} className="text-link min-w-0 truncate py-1 max-sm:basis-full" onOpen={() => setOpened(i)}>{bill.name}</BillLink>
              <span className="flex shrink-0 items-center gap-4 text-muted max-sm:w-full">{working?.id === bill.id ? working.what : (
                  <>
                    <span className="tabular-nums">{size(bill.sizeBytes)}</span>
                    <button type="button" className="text-link py-1 disabled:opacity-50" disabled={disabled || working !== null} onClick={() => { replacing.current = bill; picker.current?.click() }} aria-label={`Replace ${bill.name}`}>Replace</button>
                    <button type="button" className="py-1 font-semibold text-negative underline-offset-2 hover:underline disabled:opacity-50" disabled={disabled || working !== null} onClick={() => remove(bill)} aria-label={`Remove ${bill.name}`}>Remove</button>
                  </>
                )}
              </span>
            </li>
          ))}
          {files.map((file, i) => (
            <li key={`${file.name}${file.lastModified}${i}`} className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-2 sm:flex-nowrap">
              <span className="min-w-0 truncate py-1 text-ink max-sm:basis-full">{file.name}</span>
              <span className="flex shrink-0 items-center gap-4 text-muted max-sm:w-full">{disabled ? 'Saving…' : `${size(file.size)}, not saved yet`}
                <button type="button" className="py-1 font-semibold text-negative underline-offset-2 hover:underline disabled:opacity-50" disabled={disabled} onClick={() => onFiles(files.filter((_, n) => n !== i))} aria-label={`Leave out ${file.name}`}>Leave out</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className={`btn-outline has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-dark ${locked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
          Add photos or PDFs
          <input
            id="bills" type="file" multiple accept={Object.keys(BILL_TYPES).join(',')} className="sr-only" disabled={locked} aria-describedby="bills-help"
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])]
              const problems = picked.map((file) => billProblem(file.name, file.type, file.size))
              setError(problems.filter(Boolean).join(' ') || null)
              onFiles([...files, ...picked.filter((_, i) => !problems[i])].slice(0, BILLS_PER_EXPENSE - saved.length))
              // So the same file can be picked again after leaving it out.
              e.target.value = ''
            }}
          />
        </label>
        <p id="bills-help" className="text-xs text-muted">{full ? `That is all ${BILLS_PER_EXPENSE} bills an expense can have.` : `Up to ${BILL_MAX_MB} MB each. They are saved with the expense.`}</p>
      </div>
      <input
        ref={picker} type="file" hidden aria-label="New file for the bill" accept={Object.keys(BILL_TYPES).join(',')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file && replacing.current) replace(replacing.current, file)
        }}
      />
      {opened !== null && <BillWindow bills={saved} start={opened} owner={owner} onClose={() => setOpened(null)} />}
      {error && <p className="alert-error mt-2" role="alert">{error}</p>}
    </div>
  )
}
