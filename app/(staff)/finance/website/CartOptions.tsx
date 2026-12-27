'use client'

import { useState } from 'react'
import type { CartPicks, PickRow } from '@/lib/website/traffic'
import { CHART } from '@/lib/chartTheme'
import { formatCount } from '@/lib/format'
import { BarList, ChartCard, Choice } from '../../charts/parts'

type By = 'phones' | 'colours' | 'options'

const BY: { key: By; label: string }[] = [
  { key: 'phones', label: 'Phone' },
  { key: 'colours', label: 'Colour' },
  { key: 'options', label: 'Exact case' },
]
const SHOWN = 10

function stockNow(row: PickRow): string {
  return row.stock === 0 ? 'Sold out now' : `${formatCount(row.stock)} in stock`
}

export function CartOptions({ picks, since }: { picks: CartPicks; since: string }) {
  const [by, setBy] = useState<By>('phones')
  const rows = picks[by]
  return (
    <ChartCard
      title="What people add to cart"
      takeaway={<>Units added, by {by === 'phones' ? 'the phone they fit' : by === 'colours' ? 'colour' : 'case, colour and phone'}.{since}{picks.unknown > 0 && ` ${formatCount(picks.unknown)} more had an option Blanxer no longer lists.`}</>}
      controls={<Choice label="Show carts by" options={BY} value={by} onChange={setBy} />}
      table={{ columns: [BY.find((option) => option.key === by)!.label, 'Added to cart', 'In stock now'], rows: rows.map((row) => [row.label, formatCount(row.carts), formatCount(row.stock)]) }}
      empty={picks.options.length === 0 && picks.unknown === 0 && 'No carts counted in these dates yet. Google can take a day or two.'}
    >
      {rows.length === 0 ? <p className="py-8 text-center text-sm text-muted">{by === 'options' ? 'Blanxer no longer lists any of these.' : `None of these carts name a ${by === 'phones' ? 'phone' : 'colour'}.`}</p> : (
        <BarList color={CHART.count} rows={rows.slice(0, SHOWN).map((row) => ({ label: row.label, value: row.carts, display: formatCount(row.carts), detail: stockNow(row) }))} />
      )}
      {rows.length > SHOWN && <p className="mt-3 text-sm text-muted">The top {SHOWN} of {rows.length}. The table has them all.</p>}
    </ChartCard>
  )
}
