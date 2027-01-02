'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteExpense } from '@/lib/expenses/expenses'

export function DeleteExpenseButton({ id }: { id: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!confirm('Delete this expense and its bills? This can’t be undone.')) return
    setPending(true)
    await deleteExpense(id)
    router.refresh()
    setPending(false)
  }

  return (
    <form onSubmit={handleSubmit}>
      <button type="submit" className="cursor-pointer font-semibold text-negative underline-offset-2 hover:underline disabled:opacity-50" disabled={pending}>Delete</button>
    </form>
  )
}
