import type { Metadata } from 'next'
import { listExpenses } from '@/lib/expenses/expenses'
import { listExpenseCategories } from '@/lib/expenses/categories'
import { listRepayments } from '@/lib/expenses/repayments'
import { listBills } from '@/lib/expenses/bills'
import type { Bill } from '@/lib/expenses/billFiles'
import { bankTiming, isBusinessPayer, otherPayers } from '@/lib/statements/paidBy'
import { nepalToday } from '@/lib/nepalTime'
import type { Spend } from '@/lib/expenses/spending'
import { ExpensesBoard } from './ExpensesBoard'
import { OwedBackCard } from './OwedBackCard'
import { AddExpenseModal } from './AddExpenseModal'
import { formatDate } from '@/lib/format'
import { PageNotes } from '../../PageNotes'

export const metadata: Metadata = { title: 'Expenses' }

export const dynamic = 'force-dynamic'

export default async function ExpensesPage() {
  const [expenses, categories, repayments, bills] = await Promise.all([listExpenses(), listExpenseCategories(), listRepayments(), listBills()])
  const billsOf = new Map<string, Bill[]>()
  for (const bill of bills) billsOf.set(bill.expenseId, [...(billsOf.get(bill.expenseId) ?? []), bill])
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const today = nepalToday(new Date())

  const repaid = new Map(repayments.map((r) => [r.expenseId, r]))
  // All of it in one list here, ads included.
  const { owed } = bankTiming(expenses.map((e) => ({ id: e.id, amount: e.amount, expense_date: e.expenseDate, paid_by: e.paidBy, isAd: false })), repayments)
  const toPayBack = expenses.filter((e) => repaid.get(e.id)?.paidOn === null && !isBusinessPayer(e.paidBy))
  // "To pay back", "Paid back Dec 5, 2026", or nothing. Named when it goes to
  // someone other than whoever paid.
  const payBackNote = (id: string, paidBy: string | null) => {
    const repayment = repaid.get(id)
    if (!repayment || isBusinessPayer(paidBy)) return null
    const to = repayment.repayTo ? ` to ${repayment.repayTo}` : ''
    return repayment.paidOn === null ? `To pay back${to}` : `Paid back${to} ${formatDate(repayment.paidOn)}`
  }

  const rows: Spend[] = expenses.map((e) => ({
    id: e.id,
    date: e.expenseDate,
    paidTo: e.paidTo,
    paidBy: e.paidBy?.trim() || null,
    category: categoryName.get(e.categoryId) ?? 'Unknown',
    amount: Number(e.amount),
    amountUsd: e.amountUsd,
    note: e.note,
    payBack: payBackNote(e.id, e.paidBy),
    bills: billsOf.get(e.id) ?? [],
  }))

  return (
    <div className="page space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-2xl font-bold text-ink">Expenses</h1>
            <PageNotes
              notes={[
                'An expense counts in the month of its date, on the Data page, Today and Statements.',
                'Enter stock here when you pay for it. It counts in full that month, not as the cases sell.',
                'When someone else pays, such as ads on a partner\'s card, enter it once under their name. Paying them back later is not a second expense: mark it as paid back, and Statements takes the money out of the bank that day. Ads being paid back come off the month-end balance straight away.',
                'Only the rupee amount is added up. The dollar amount is for reference.',
                'Photos and PDFs of bills can be added when you add or edit an expense. Point at a bill to see which one it is, and press it to look closer. Replace or remove one on the Edit page. Only signed-in staff can open them, and deleting the expense deletes them.',
                'Boosts paid to Meta count once they are entered here, by hand or by closing the month in Statements. Ads & sales shows what Meta reports.',
              ]}
            />
          </div>
          <p className="mt-1 max-w-prose text-sm text-muted">What the store spends, what it goes on and who pays.</p>
        </div>
        <AddExpenseModal categories={categories} people={otherPayers(expenses.map((e) => e.paidBy))} />
      </div>
      {toPayBack.length > 0 && (
        <OwedBackCard items={toPayBack.map((e) => ({ id: e.id, repayTo: repaid.get(e.id)?.repayTo ?? e.paidBy!.trim(), paidTo: e.paidTo, amount: e.amount, date: e.expenseDate }))} totals={owed} today={today} />
      )}
      {rows.length === 0 ? (
        <p className="card text-sm text-muted">No expenses yet. Press Add expense to enter the first one.</p>
      ) : (
        <ExpensesBoard rows={rows} thisMonth={today.slice(0, 7)} />
      )}
    </div>
  )
}
