'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { setBankBalance } from '@/lib/bankBalance/bankBalance'
import { formatRupees } from '@/lib/format'

export function BankBalanceCard({ amount }: { amount: number }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(String(amount))
  const [pending, setPending] = useState(false)

  async function handleSave(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      await setBankBalance(Number(value))
      setEditing(false)
      router.refresh()
    } finally {
      setPending(false)
    }
  }

  if (editing) {
    return (
      <form onSubmit={handleSave} className="flex items-end gap-2">
        <div>
          <label className="field-label" htmlFor="bankBalance">Current bank balance</label>
          <input
            id="bankBalance"
            type="number"
            step="0.01"
            className="field-input w-40"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
          />
        </div>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" className="btn-outline" onClick={() => { setEditing(false); setValue(String(amount)) }}>
          Cancel
        </button>
      </form>
    )
  }

  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
      Bank balance
      <span className="text-xl font-bold tabular-nums text-ink">{formatRupees(amount)}</span>
      <button type="button" className="text-link" onClick={() => setEditing(true)}>Update</button>
    </p>
  )
}
