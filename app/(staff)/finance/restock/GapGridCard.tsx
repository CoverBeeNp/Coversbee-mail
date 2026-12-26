'use client'

import { useMemo } from 'react'
import { gapGrid, type PhoneStock } from '@/lib/restock/phones'
import { CHART, SHADES } from '@/lib/chartTheme'
import { ChartCard } from '../../charts/parts'

function shadeIndex(value: number, max: number): number {
  return Math.min(SHADES.loss.length - 1, Math.ceil((value / Math.max(max, SHADES.loss.length)) * SHADES.loss.length) - 1)
}

// Phones down, designs across, and in each cell how many colours are sold out.
export function GapGridCard({ phones, phone, onPick }: { phones: PhoneStock[]; phone: string; onPick: (phone: string) => void }) {
  const grid = useMemo(() => gapGrid(phones), [phones])
  return (
    <ChartCard
      title="Where the gaps are"
      takeaway="How many colours of each design are sold out but still selling, on the phones that sell most. Press a phone to open it."
      empty={grid.rows.length === 0 && 'Nothing that sells has run out.'}
    >
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[44rem] table-fixed border-separate border-spacing-0.5 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-36 bg-surface"><span className="sr-only">Phone</span></th>
              {grid.designs.map((design) => <th key={design} scope="col" className="px-1 pb-1 text-center align-bottom text-xs font-medium text-muted">{design}</th>)}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row) => (
              <tr key={row.phone}>
                <th scope="row" className="sticky left-0 z-10 bg-surface pr-2 text-left font-normal">
                  <button type="button" onClick={() => onPick(row.phone)} className={`text-left text-ink underline-offset-2 hover:underline ${row.phone === phone ? 'font-bold' : ''}`}>{row.phone}</button>
                </th>
                {row.cells.map((cell, i) => {
                  if (cell.styles === 0) return <td key={grid.designs[i]} className="text-center text-xs text-muted"><span className="sr-only">Not made</span></td>
                  const step = cell.soldOut > 0 ? shadeIndex(cell.soldOut, grid.max) : null
                  return (
                    <td
                      key={grid.designs[i]}
                      title={`${row.phone}, ${grid.designs[i]}: ${cell.soldOut} of ${cell.styles} sold out`}
                      className={`h-8 rounded-sm text-center tabular-nums ${step === null ? 'text-muted' : step > 1 ? 'font-semibold text-surface' : 'font-semibold text-ink'}`}
                      style={{ backgroundColor: step === null ? CHART.grid : SHADES.loss[step] }}
                    >
                      {cell.soldOut}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">Darker means more colours sold out. An empty space means the design hasn&apos;t been stocked for that phone.</p>
    </ChartCard>
  )
}
