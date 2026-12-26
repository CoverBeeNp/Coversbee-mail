import type { Metadata } from 'next'
import Link from 'next/link'
import { listExpenses } from '@/lib/expenses/expenses'
import { listExpenseCategories } from '@/lib/expenses/categories'
import { paymentLeaderboard } from '@/lib/analytics/paymentLeaderboard'
import { DeleteExpenseButton } from './DeleteExpenseButton'
import { PaymentLeaderboard } from './PaymentLeaderboard'
import { AddExpenseModal } from './AddExpenseModal'
import { formatAmount, formatDate } from '@/lib/format'
import { toCsv } from '@/lib/csv'
import { PageNotes } from '../../PageNotes'
import { ExportCsvButton } from '../ExportCsvButton'

export const metadata: Metadata = { title: 'Expenses' }

export const dynamic = 'force-dynamic'

export default async function ExpensesPage() {
  const [expenses, categories] = await Promise.all([listExpenses(), listExpenseCategories()])
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))
  const leaderboard = paymentLeaderboard(expenses.map((e) => ({ paidBy: e.paidBy, amount: e.amount })))

  const csv = toCsv(
    ['Date', 'Payment to', 'Payment by', 'Category', 'Amount (Rs)', 'Amount ($)', 'Description'],
    expenses.map((expense) => [
      expense.expenseDate,
      expense.paidTo ?? '',
      expense.paidBy ?? '',
      categoryName.get(expense.categoryId) ?? 'Unknown',
      expense.amount,
      expense.amountUsd ?? '',
      expense.note ?? '',
    ])
  )

  return (
    <div className="page">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-ink">Expenses</h1>
        <div className="flex gap-2">
          <ExportCsvButton filename="expenses.csv" csv={csv} />
          <AddExpenseModal categories={categories} />
        </div>
      </div>
      <div className="mb-6">
        <PaymentLeaderboard rows={leaderboard} />
      </div>
      {expenses.length === 0 ? (
        <div className="card text-sm text-muted">No expenses yet. Add your first one using the Add expense button.</div>
      ) : (
        <div className="table-shell overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th className="max-md:hidden">Date</th>
                <th>Payment to</th>
                <th className="max-md:hidden">Payment by</th>
                <th className="max-md:hidden">Category</th>
                <th className="num">Amount (Rs)</th>
                <th className="num max-md:hidden">Amount ($)</th>
                <th className="max-md:hidden">Description</th>
                <th><span className="sr-only">Edit or delete</span></th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id}>
                  <td className="whitespace-nowrap max-md:hidden">{formatDate(expense.expenseDate)}</td>
                  <td>
                    {expense.paidTo}
                    <span className="block text-xs text-muted md:hidden">{categoryName.get(expense.categoryId) ?? 'Unknown'}, by {expense.paidBy}</span>
                    <span className="block text-xs text-muted md:hidden">{formatDate(expense.expenseDate)}</span>
                    {expense.note && <span className="block text-xs text-muted md:hidden">{expense.note}</span>}
                  </td>
                  <td className="max-md:hidden">{expense.paidBy}</td>
                  <td className="max-md:hidden">{categoryName.get(expense.categoryId) ?? 'Unknown'}</td>
                  <td className="num whitespace-nowrap">
                    {formatAmount(expense.amount)}
                    {expense.amountUsd != null && <span className="block text-xs text-muted md:hidden">{formatAmount(expense.amountUsd)} $</span>}
                  </td>
                  <td className="num whitespace-nowrap max-md:hidden">{expense.amountUsd != null ? formatAmount(expense.amountUsd) : ''}</td>
                  <td className="max-md:hidden">{expense.note}</td>
                  <td>
                    <div className="flex gap-2 max-md:flex-col">
                      <Link href={`/finance/expenses/${expense.id}/edit`} className="btn-outline">Edit</Link>
                      <DeleteExpenseButton id={expense.id} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-6">
        <PageNotes
          notes={[
            'An expense counts in the month of its date, on the Data page, Today and Statements.',
            'Enter stock here when you pay for it. It counts in full that month, not as the cases sell.',
            'Only the rupee amount is added up. The dollar amount is for reference.',
            'Boosts paid to Meta count as an expense only if they are entered here. Ads & sales shows what Meta reports.',
          ]}
        />
      </div>
    </div>
  )
}
