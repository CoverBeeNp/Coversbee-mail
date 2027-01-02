'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { deleteStatement } from '@/lib/statements/statements'

export function DeleteStatementButton({ month }: { month: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function handleClick() {
    if (!confirm(`Delete the statement for ${month}? This removes its month-end balance, notes and earlier versions too. To take in a changed expense or sale, use Update figures instead. You can save the month again afterwards, with current figures. Expenses and Daraz sales saved when the month was closed stay in the app.`)) return
    setPending(true)
    await deleteStatement(month)
    router.push('/finance/statements')
    router.refresh()
  }

  return (
    <button type="button" className="btn-outline print:hidden" onClick={handleClick} disabled={pending}>
      {pending ? 'Deleting…' : 'Delete'}
    </button>
  )
}
