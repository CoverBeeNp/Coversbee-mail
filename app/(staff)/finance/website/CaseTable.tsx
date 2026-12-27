'use client'

import { useState } from 'react'
import type { CaseRow } from '@/lib/website/traffic'
import { formatCount } from '@/lib/format'
import { Choice } from '../../charts/parts'

type Show = 'all' | 'unsold' | 'soldout'

const SHOWN_AT_FIRST = 15

const EMPTY: Record<Show, string> = {
  all: 'No cases counted yet. Google can take a day or two to show them.',
  unsold: 'Every case people opened has sold in these dates.',
  soldout: 'Nothing people opened is sold out.',
}

export function CaseTable({ cases, since }: { cases: CaseRow[]; since: string }) {
  const [show, setShow] = useState<Show>('all')
  const [showAll, setShowAll] = useState(false)
  const unsold = cases.filter((row) => row.sold === 0)
  const soldOut = cases.filter((row) => row.stock === 0)
  const rows = show === 'unsold' ? unsold : show === 'soldout' ? soldOut : cases
  const shown = showAll ? rows : rows.slice(0, SHOWN_AT_FIRST)

  return (
    <section className="table-shell">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-ink">Cases people look at</h2>
          <p className="mt-0.5 text-sm text-muted">Views on the website beside what sold anywhere and what is left.{since}</p>
        </div>
        <Choice
          label="Show cases"
          options={[
            { key: 'all', label: 'All' },
            { key: 'unsold', label: `Not sold (${unsold.length})` },
            { key: 'soldout', label: `Sold out (${soldOut.length})` },
          ]}
          value={show}
          onChange={setShow}
        />
      </div>
      {rows.length === 0 ? <p className="px-5 py-10 text-center text-sm text-muted">{cases.length === 0 ? EMPTY.all : EMPTY[show]}</p> : (
        <table>
          <thead>
            <tr>
              <th>Case</th>
              <th className="num">Views</th>
              <th className="num max-md:hidden">Added to cart</th>
              <th className="num">Sold</th>
              <th className="num">In stock<span className="max-md:hidden"> now</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.name}>
                <td className="text-ink">
                  {row.name}
                  <span className="block text-sm text-muted md:hidden">{formatCount(row.carts)} added to cart</span>
                </td>
                <td className="num font-semibold text-ink">{formatCount(row.views)}</td>
                <td className="num text-ink-soft max-md:hidden">{formatCount(row.carts)}</td>
                <td className="num text-ink-soft">{formatCount(row.sold)}</td>
                <td className="num text-ink-soft">
                  {row.stock === null ? '—' : row.stock === 0 ? <span className="badge-danger">Sold out</span> : (
                    <>
                      {formatCount(row.stock)}
                      {row.options > 1 && <span className="block text-xs text-muted">{row.optionsIn} of {row.options} options</span>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > SHOWN_AT_FIRST && (
        <div className="border-t border-line px-5 py-3">
          <button type="button" className="text-link text-sm" onClick={() => setShowAll((on) => !on)}>{showAll ? `Show the top ${SHOWN_AT_FIRST}` : `Show all ${rows.length} cases`}</button>
        </div>
      )}
    </section>
  )
}
