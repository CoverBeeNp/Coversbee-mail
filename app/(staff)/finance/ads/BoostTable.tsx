'use client'

import { useState } from 'react'
import type { BoostSummary } from '@/lib/ads/adInsights'
import { formatCount, formatDate, formatPercent, formatUsd } from '@/lib/format'

type SortKey = 'spend' | 'conversations' | 'costPerConversation' | 'metaOrders' | 'lastDay'

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'spend', label: 'Spend' },
  { key: 'conversations', label: 'Conversations' },
  { key: 'costPerConversation', label: 'Cheapest conversations' },
  { key: 'metaOrders', label: 'Meta orders' },
  { key: 'lastDay', label: 'Most recent' },
]

const SHOWN_AT_FIRST = 15

function compare(a: BoostSummary, b: BoostSummary, key: SortKey): number {
  if (key === 'lastDay') return b.lastDay.localeCompare(a.lastDay)
  if (key === 'costPerConversation') {
    // Boosts with no conversations go last rather than counting as free.
    if (a.costPerConversation === null) return b.costPerConversation === null ? 0 : 1
    if (b.costPerConversation === null) return -1
    return a.costPerConversation - b.costPerConversation
  }
  return b[key] - a[key]
}

function ranRange(boost: BoostSummary): string {
  return boost.firstDay === boost.lastDay ? formatDate(boost.firstDay) : `${formatDate(boost.firstDay)} to ${formatDate(boost.lastDay)}`
}

// designs: each boost's case design from its caption, or null before migration 0022.
export function BoostTable({ boosts, designs = null }: { boosts: BoostSummary[]; designs?: Record<string, string | null> | null }) {
  const [sort, setSort] = useState<SortKey>('spend')
  const [showAll, setShowAll] = useState(false)
  const sorted = [...boosts].sort((a, b) => compare(a, b, sort))
  const shown = showAll ? sorted : sorted.slice(0, SHOWN_AT_FIRST)

  return (
    <section className="table-shell">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h2 className="font-semibold text-ink">Each boost</h2>
        <label className="flex items-center gap-2 text-xs text-muted">
          Sort by
          <select className="field-input h-8 w-48 py-0 text-xs" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            {SORTS.map((option) => (
              <option key={option.key} value={option.key}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>
      {boosts.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No boosts in this range.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th>Post</th>
                  {designs && <th>Design</th>}
                  <th>Ran</th>
                  <th className="text-right">Spend</th>
                  <th className="text-right">Views</th>
                  <th className="text-right">Click rate</th>
                  <th className="text-right">Conversations</th>
                  <th className="text-right">Per conversation</th>
                  <th className="text-right">Meta orders</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((boost) => (
                  <tr key={boost.adId}>
                    <td className="max-w-xs truncate text-ink" title={boost.name}>{boost.name}</td>
                    {designs && <td className="whitespace-nowrap text-ink-soft">{designs[boost.adId] ?? '—'}</td>}
                    <td className="whitespace-nowrap text-ink-soft">
                      {ranRange(boost)}
                      <span className="block text-xs text-muted">{boost.daysRunning} {boost.daysRunning === 1 ? 'day' : 'days'} with spend</span>
                    </td>
                    <td className="text-right tabular-nums text-ink-soft">{formatUsd(boost.spend)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatCount(boost.impressions)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{boost.clickRate === null ? '—' : formatPercent(boost.clickRate)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatCount(boost.conversations)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{boost.costPerConversation === null ? '—' : formatUsd(boost.costPerConversation)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatCount(boost.metaOrders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sorted.length > SHOWN_AT_FIRST && (
            <div className="border-t border-line px-5 py-3">
              <button type="button" className="text-xs font-semibold text-gold-dark hover:underline" onClick={() => setShowAll((v) => !v)}>
                {showAll ? `Show the top ${SHOWN_AT_FIRST}` : `Show all ${sorted.length} boosts`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
