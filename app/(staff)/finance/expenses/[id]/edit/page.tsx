import type { Metadata } from 'next'
import { listExpenses } from '@/lib/expenses/expenses'
import { listExpenseCategories } from '@/lib/expenses/categories'
import { listRepayments } from '@/lib/expenses/repayments'
import { listBills } from '@/lib/expenses/bills'
import { otherPayers } from '@/lib/statements/paidBy'
import { ExpenseForm } from '../../ExpenseForm'
import { notFound } from 'next/navigation'

export const metadata: Metadata = { title: 'Edit expense' }

export const dynamic = 'force-dynamic'

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [expenses, categories, repayments] = await Promise.all([listExpenses(), listExpenseCategories(), listRepayments()])
  const existing = expenses.find((e) => e.id === id)
  if (!existing) notFound()
  const bills = await listBills(id)

  return (
    <div className="page-narrow space-y-6">
      <h1 className="text-2xl font-bold text-ink">Edit expense</h1>
      <ExpenseForm categories={categories} existing={existing} repayment={repayments.find((r) => r.expenseId === id)} people={otherPayers(expenses.map((e) => e.paidBy))} bills={bills} />
    </div>
  )
}
