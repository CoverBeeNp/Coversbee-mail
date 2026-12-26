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
        <label className="flex items-center gap-2 text-sm text-muted">
          Sort by
          <select className="field-input w-52" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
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
                  {designs && <th className="max-md:hidden">Design</th>}
                  <th className="max-md:hidden">Ran</th>
                  <th className="num">Spend</th>
                  <th className="num max-md:hidden">Views</th>
                  <th className="num max-2xl:hidden">Click rate</th>
                  <th className="num">Conversations</th>
                  <th className="num max-md:hidden">Per conversation</th>
                  <th className="num max-md:hidden">Meta orders</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((boost) => (
                  <tr key={boost.adId}>
                    <td className="max-w-32 text-ink md:max-w-xs" title={boost.name}>
                      <span className="block truncate">{boost.name}</span>
                      <span className="block truncate text-sm text-muted md:hidden">{designs?.[boost.adId] ?? formatDate(boost.lastDay)}</span>
                    </td>
                    {designs && <td className="whitespace-nowrap text-ink-soft max-md:hidden">{designs[boost.adId] ?? '—'}</td>}
                    <td className="whitespace-nowrap text-ink-soft max-md:hidden">
                      {ranRange(boost)}
                      <span className="block text-xs text-muted">{boost.daysRunning} {boost.daysRunning === 1 ? 'day' : 'days'} with spend</span>
                    </td>
                    <td className="num text-ink-soft">{formatUsd(boost.spend)}</td>
                    <td className="num text-ink-soft max-md:hidden">{formatCount(boost.impressions)}</td>
                    <td className="num text-ink-soft max-2xl:hidden">{boost.clickRate === null ? '—' : formatPercent(boost.clickRate)}</td>
                    <td className="num text-ink-soft">{formatCount(boost.conversations)}{boost.costPerConversation !== null && <span className="block text-sm text-muted md:hidden">{formatUsd(boost.costPerConversation)} each</span>}</td>
                    <td className="num text-ink-soft max-md:hidden">{boost.costPerConversation === null ? '—' : formatUsd(boost.costPerConversation)}</td>
                    <td className="num text-ink-soft max-md:hidden">{formatCount(boost.metaOrders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sorted.length > SHOWN_AT_FIRST && (
            <div className="border-t border-line px-5 py-3">
              <button type="button" className="text-link text-sm" onClick={() => setShowAll((v) => !v)}>
                {showAll ? `Show the top ${SHOWN_AT_FIRST}` : `Show all ${sorted.length} boosts`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
