'use client'

import { Modal } from '../Modal'
import { ExpenseForm } from './ExpenseForm'
import type { ExpenseCategory } from '@/lib/expenses/categories'

export function AddExpenseModal({ categories, people }: { categories: ExpenseCategory[]; people: string[] }) {
  return (
    <Modal triggerLabel="Add expense" triggerClassName="btn-gold" title="Add an expense">
      <ExpenseForm categories={categories} people={people} />
    </Modal>
  )
}
