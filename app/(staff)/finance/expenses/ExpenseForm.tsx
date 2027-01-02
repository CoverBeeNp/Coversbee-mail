'use client'

import { nepalToday } from '@/lib/nepalTime'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createExpense, updateExpense, type Expense, type ExpenseInput } from '@/lib/expenses/expenses'
import { saveRepayment, type Repayment } from '@/lib/expenses/repayments'
import { BUSINESS_PAYER, isBusinessPayer } from '@/lib/statements/paidBy'
import type { ExpenseCategory } from '@/lib/expenses/categories'
import { useModalClose } from '../Modal'
import { uploadBill } from '@/lib/expenses/uploadBill'
import type { Bill } from '@/lib/expenses/billFiles'
import { BillsField } from './BillsField'
import { RepaidTo } from '../RepaidTo'

export function ExpenseForm({
  categories,
  existing,
  repayment,
  people,
  bills = [],
}: {
  categories: ExpenseCategory[]
  existing?: Expense
  repayment?: Repayment
  people: string[]
  bills?: Bill[]
}) {
  const router = useRouter()
  const closeModal = useModalClose()
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? categories[0]?.id ?? '')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [amountUsd, setAmountUsd] = useState(existing?.amountUsd != null ? String(existing.amountUsd) : '')
  const [expenseDate, setExpenseDate] = useState(existing?.expenseDate ?? nepalToday(new Date()))
  const [paidTo, setPaidTo] = useState(existing?.paidTo ?? '')
  const [paidBy, setPaidBy] = useState(existing?.paidBy ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [owed, setOwed] = useState(repayment !== undefined)
  const [repayTo, setRepayTo] = useState(repayment?.repayTo ?? '')
  const [paidBackOn, setPaidBackOn] = useState(repayment?.paidOn ?? '')
  const [files, setFiles] = useState<File[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Set once a new expense is saved, so trying again doesn't add it twice.
  const [savedId, setSavedId] = useState(existing?.id)
  const byOther = !isBusinessPayer(paidBy)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    const input: ExpenseInput = {
      categoryId,
      amount: Number(amount),
      expenseDate,
      note: note || null,
      paidTo: paidTo || null,
      paidBy: paidBy || null,
      amountUsd: amountUsd ? Number(amountUsd) : null,
    }
    try {
      const { id } = savedId ? await updateExpense(savedId, input) : await createExpense(input)
      setSavedId(id)
      if ((byOther && owed) || repayment) {
        const problem = await saveRepayment(id, byOther && owed, paidBackOn || null, repayTo || null)
        if (problem) {
          setError(`The expense is saved. ${problem}`)
          return
        }
      }
      // One at a time, and each leaves the list once it is saved, so trying again
      // doesn't add it twice.
      const problems: string[] = []
      let waiting = files
      for (const file of files) {
        const problem = await uploadBill(id, file).catch(() => `"${file.name}" didn't upload. Check your connection.`)
        if (problem) problems.push(problem)
        else setFiles((waiting = waiting.filter((other) => other !== file)))
      }
      if (problems.length > 0) {
        setError(`The expense is saved, but not every bill. ${problems.join(' ')}`)
        return
      }
      if (existing) router.push('/finance/expenses')
      else {
        setSavedId(undefined)
        closeModal()
      }
    } catch {
      setError("Couldn't save. Check your connection and try again.")
    } finally {
      setPending(false)
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className={existing ? 'card space-y-4' : 'space-y-4'}>
      <div>
        <label className="field-label" htmlFor="category">Category</label>
        <select id="category" className="field-input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="field-label" htmlFor="paidTo">Payment to</label>
        <input id="paidTo" type="text" className="field-input" value={paidTo} onChange={(e) => setPaidTo(e.target.value)} required />
      </div>
      <div>
        <label className="field-label" htmlFor="paidBy">Payment by</label>
        <input id="paidBy" type="text" className="field-input" value={paidBy} onChange={(e) => setPaidBy(e.target.value)} required />
        <p className="mt-1 text-xs text-muted">Type {BUSINESS_PAYER} if the business paid. Otherwise type who did, and the bank balance check leaves it out until it is paid back.</p>
      </div>
      {byOther && (
        <div className="space-y-3 rounded-lg border border-line bg-paper px-4 py-3">
          <RepaidTo payer={paidBy} people={people} owed={owed} onOwed={setOwed} value={repayTo} onChange={setRepayTo} />
          {owed && (
            <div>
              <label className="field-label" htmlFor="paidBackOn">Paid back on (leave empty until it is)</label>
              <input id="paidBackOn" type="date" className="field-input" value={paidBackOn} onChange={(e) => setPaidBackOn(e.target.value)} />
            </div>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="amount">Amount (Rs)</label>
          <input id="amount" type="number" step="0.01" className="field-input" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </div>
        <div>
          <label className="field-label" htmlFor="amountUsd">Amount ($, optional)</label>
          <input id="amountUsd" type="number" step="0.01" className="field-input" value={amountUsd} onChange={(e) => setAmountUsd(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="expenseDate">Date</label>
        <input id="expenseDate" type="date" className="field-input" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} required />
      </div>
      <div>
        <label className="field-label" htmlFor="note">Description</label>
        <input id="note" type="text" className="field-input" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <BillsField saved={bills} owner={existing && { who: existing.paidTo || 'Expense', date: existing.expenseDate, amount: Number(existing.amount) }} files={files} onFiles={setFiles} disabled={pending} />
      {error && <p className="alert-error" role="alert">{error}</p>}
      <button type="submit" className="btn-primary" disabled={pending || !categoryId}>
        {pending ? 'Saving…' : existing ? 'Save changes' : 'Add expense'}
      </button>
    </form>
  )
}
