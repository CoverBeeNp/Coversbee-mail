'use client'

import { useMemo, useState } from 'react'
import type { RestockRow } from '@/lib/restock/restock'
import { stockByPhone } from '@/lib/restock/phones'
import { GapGridCard } from './GapGridCard'
import { PhoneStockCard } from './PhoneStockCard'

const PHONE_SECTION = 'by-phone'

// The phone picked at the top is shared with the grid.
export function RestockBoard({ rows }: { rows: RestockRow[] }) {
  const phones = useMemo(() => stockByPhone(rows), [rows])
  const [phone, setPhone] = useState(phones[0]?.phone ?? '')

  function openPhone(name: string) {
    setPhone(name)
    document.getElementById(PHONE_SECTION)?.scrollIntoView({ block: 'start' })
  }

  return (
    <>
      <div id={PHONE_SECTION} className="scroll-mt-20">
        <PhoneStockCard phones={phones} phone={phone} onPick={setPhone} />
      </div>
      <GapGridCard phones={phones} phone={phone} onPick={openPhone} />
    </>
  )
}
