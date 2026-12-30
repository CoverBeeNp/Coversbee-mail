'use client'

import { Fragment, useState } from 'react'
import type { RunningBoost } from '@/lib/ads/runningBoosts'
import { ratio } from '@/lib/ads/adInsights'
import { formatCount, formatDate, formatUsd } from '@/lib/format'
import { ChartCard } from '../../charts/parts'

const SIGN: Record<RunningBoost['sign'], { text: string; className: string }> = {
  stop: { text: 'Time to stop', className: 'font-semibold text-negative' },
  keep: { text: 'Keep running', className: 'text-ink' },
  early: { text: 'Too early to say', className: 'text-muted' },
}

function takeaway(boosts: RunningBoost[], average: number): string {
  const stop = boosts.filter((boost) => boost.sign === 'stop')
  const usual = `the usual ${formatUsd(average)} a conversation`
  if (stop.length === 0) return `None costs clearly more than ${usual}.`
  return `${stop.length === 1 ? '1 boost costs' : `${formatCount(stop.length)} boosts cost`} clearly more than ${usual}. Put that money into a new boost instead.`
}

export function RunningBoosts({ boosts, average, designs }: { boosts: RunningBoost[]; average: number | null; designs: Record<string, string | null> | null }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ChartCard title="Boosts running now" takeaway={average !== null && `${takeaway(boosts, average)} Press a boost to see each day.`}>
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Post</th>
              {designs && <th className="max-xl:hidden">Design</th>}
              <th className="max-xl:hidden">Started</th>
              <th className="num max-xl:hidden">Spend</th>
              <th className="num max-xl:hidden">Per conversation</th>
              <th className="num max-xl:hidden">Per order</th>
              <th className="num xl:hidden">Each</th>
              <th>What to do</th>
            </tr>
          </thead>
          <tbody>
            {boosts.map((boost) => {
              const isOpen = open === boost.adId
              const panel = `boost-days-${boost.adId}`
              return (
                <Fragment key={boost.adId}>
                  <tr>
                    <td className="max-w-32 text-ink md:max-w-xs" title={boost.name}>
                      <button type="button" aria-expanded={isOpen} aria-controls={isOpen ? panel : undefined} onClick={() => setOpen(isOpen ? null : boost.adId)} className="flex w-full cursor-pointer items-center gap-2 text-left underline-offset-2 hover:underline">
                        <Chevron open={isOpen} />
                        <span className="truncate">{boost.name}</span>
                      </button>
                      <span className="block pl-5 text-xs text-muted xl:hidden">Since {formatDate(boost.firstDay)}, {formatUsd(boost.spend)}</span>
                    </td>
                    {designs && <td className="whitespace-nowrap text-ink-soft max-xl:hidden">{designs[boost.adId] ?? '—'}</td>}
                    <td className="whitespace-nowrap text-ink-soft max-xl:hidden">{formatDate(boost.firstDay)}</td>
                    <td className="num text-ink-soft max-xl:hidden">{formatUsd(boost.spend)}</td>
                    <td className="num text-ink-soft max-xl:hidden"><Cost spend={boost.spend} count={boost.conversations} what="conversation" /></td>
                    <td className="num text-ink-soft max-xl:hidden"><Cost spend={boost.spend} count={boost.orders} what="order" /></td>
                    <td className="num text-ink-soft xl:hidden">{boost.costPerConversation === null ? '—' : formatUsd(boost.costPerConversation)}</td>
                    <td className={SIGN[boost.sign].className}>{SIGN[boost.sign].text}</td>
                  </tr>
                  {isOpen && (
                    <tr id={panel}>
                      <td colSpan={designs ? 8 : 7} className="bg-paper max-md:p-0!"><Days boost={boost} /></td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </ChartCard>
  )
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={`size-3 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 2l4 4-4 4" />
    </svg>
  )
}

// What each one cost, over how many there were.
function Cost({ spend, count, what }: { spend: number; count: number; what: 'conversation' | 'order' }) {
  const each = ratio(spend, count)
  return (
    <>
      {each === null ? '—' : formatUsd(each)}
      <span className="block whitespace-nowrap text-xs text-muted">{formatCount(count)} {count === 1 ? what : `${what}s`}</span>
    </>
  )
}

function PerLabel({ what }: { what: string }) {
  return <><span className="max-md:hidden">Per {what}</span><span className="capitalize md:hidden">{what}</span></>
}

function Days({ boost }: { boost: RunningBoost }) {
  return (
    <div className="table-shell max-md:rounded-none max-md:border-0 max-md:[&_td]:px-2! max-md:[&_th]:px-2!">
      <table>
        <thead>
          <tr><th>Day</th><th className="num">Spend</th><th className="num"><PerLabel what="conversation" /></th><th className="num"><PerLabel what="order" /></th></tr>
        </thead>
        <tbody>
          {boost.days.map((day) => (
            <tr key={day.day}>
              <td className="text-ink">{formatDate(day.day).replace(/, \d{4}$/, '')}{day.counting && <span className="block text-xs text-muted">Still counting</span>}</td>
              <td className="num text-ink-soft">{formatUsd(day.spend)}</td>
              <td className="num text-ink-soft"><Cost spend={day.spend} count={day.conversations} what="conversation" /></td>
              <td className="num text-ink-soft"><Cost spend={day.spend} count={day.orders} what="order" /></td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="text-ink">Total</td>
            <td className="num text-ink">{formatUsd(boost.spend)}</td>
            <td className="num text-ink"><Cost spend={boost.spend} count={boost.conversations} what="conversation" /></td>
            <td className="num text-ink"><Cost spend={boost.spend} count={boost.orders} what="order" /></td>
          </tr>
        </tbody>
      </table>
      <p className="border-t border-line px-4 py-2 text-xs font-normal text-muted">Orders are Meta&apos;s own count, not matched to Blanxer.</p>
    </div>
  )
}
