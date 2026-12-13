'use client'

import { useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts'
import { GENDER_LABEL, GENDERS, MIN_CONVERSATIONS, type AgeFigures, type DesignAudience, type Lean } from '@/lib/ads/audience'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART } from '@/lib/chartTheme'
import { formatCount, formatUsd } from '@/lib/format'
import { StatTile } from '../../StatTile'

export type UnmatchedBoost = { adId: string; caption: string; spend: number; conversations: number }

const NO_DESIGN = 'No single design'

function designName(design: DesignAudience): string {
  return design.product ?? NO_DESIGN
}

function share(value: number | null): string {
  return value === null ? '—' : `${Math.round(value * 100)}%`
}

function usdOrDash(value: number | null): string {
  return value === null ? '—' : formatUsd(value)
}

function ageLabel(age: string): string {
  return age.replace('-', '–')
}

// A short answer for the table; the full sentence sits under the chart.
function leanShort(lean: Lean): string {
  if (lean.kind === 'too_few') return 'Too few to say'
  if (lean.kind === 'even') return 'Both'
  return `${GENDER_LABEL[lean.gender]}${lean.topAge ? ` ${ageLabel(lean.topAge)}` : ''}`
}

function leanSentence(design: DesignAudience): string {
  const { lean } = design
  if (lean.kind === 'too_few') {
    return `Not enough conversations to say yet: this needs at least ${MIN_CONVERSATIONS}, and there are ${formatCount(design.conversations)}.`
  }
  const [women, men] = design.genders
  const costs = `${usdOrDash(women.costPerConversation)} per conversation from women, ${usdOrDash(men.costPerConversation)} from men`
  if (lean.kind === 'even') {
    const mostly = women.shareOfConversations !== null && women.shareOfConversations >= 0.65
      ? `Most conversations came from women (${share(women.shareOfConversations)}), but men`
      : men.shareOfConversations !== null && men.shareOfConversations >= 0.65
        ? `Most conversations came from men (${share(men.shareOfConversations)}), but women`
        : 'Women and men'
    const rest = mostly === 'Women and men' ? 'cost about the same' : 'cost about the same per conversation'
    return `${mostly} ${rest} (${costs}), so there's no need to narrow the audience by gender.`
  }
  const who = GENDER_LABEL[lean.gender].toLowerCase()
  const age = lean.topAge ? `, mostly aged ${ageLabel(lean.topAge)}` : ''
  return `Lean towards ${who}${age}: their conversations cost ${Math.round(lean.cheaperBy * 100)}% less (${costs}).`
}

type AgeDatum = AgeFigures & { label: string }

function AgeTooltip({ active, payload }: { active?: boolean; payload?: { payload: AgeDatum }[] }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold text-ink">Aged {d.label}</p>
      {GENDERS.map((g) => (
        <p key={g} className="text-ink-soft">
          {GENDER_LABEL[g]}: <span className="tabular-nums">{formatCount(d[g])}</span> conversations
        </p>
      ))}
      <p className="text-ink-soft">
        Cost per conversation: <span className="tabular-nums">{usdOrDash(d.costPerConversation)}</span>
      </p>
    </div>
  )
}

function DesignDetail({ design }: { design: DesignAudience }) {
  const [women, men] = design.genders
  const ages: AgeDatum[] = design.ages.filter((a) => a.age !== 'Unknown').map((a) => ({ ...a, label: ageLabel(a.age) }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile size="small" label="Women: per conversation" value={usdOrDash(women.costPerConversation)} note={`${formatCount(women.conversations)} conversations`} />
        <StatTile size="small" label="Men: per conversation" value={usdOrDash(men.costPerConversation)} note={`${formatCount(men.conversations)} conversations`} />
        <StatTile size="small" label="Conversations from women" value={share(women.shareOfConversations)} note={`${share(women.shareOfImpressions)} of the views`} />
        <StatTile size="small" label="Spend" value={formatUsd(design.spend)} note={`${formatCount(design.conversations)} conversations in all`} />
      </div>
      <p className="text-sm text-ink-soft">{leanSentence(design)}</p>

      {ages.length > 0 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div>
            <p className="mb-1 text-xs text-muted">Conversations started, by age band</p>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ages} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} />
                  <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
                  <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
                  <Tooltip content={<AgeTooltip />} cursor={{ fill: CHART.grid, opacity: 0.4 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span className="text-ink-soft">{value}</span>} />
                  {GENDERS.map((g) => (
                    <Bar key={g} dataKey={g} name={GENDER_LABEL[g]} fill={CHART[g === 'female' ? 'women' : 'men']} radius={BAR_RADIUS_TOP} maxBarSize={28} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="table-shell self-start">
            <table>
              <thead>
                <tr>
                  <th>Age</th>
                  <th className="text-right">Women</th>
                  <th className="text-right">Men</th>
                  <th className="text-right">Spend</th>
                  <th className="text-right">Per conversation</th>
                </tr>
              </thead>
              <tbody>
                {design.ages.map((a) => (
                  <tr key={a.age}>
                    <td className="text-ink">{ageLabel(a.age)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatCount(a.female)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatCount(a.male)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{formatUsd(a.spend)}</td>
                    <td className="text-right tabular-nums text-ink-soft">{usdOrDash(a.costPerConversation)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// Who responded to boosts for each case design: the design is read from the
// post caption, and the figures are Meta's split by gender and age band.
export function AudienceSection({ designs, unmatched }: { designs: DesignAudience[]; unmatched: UnmatchedBoost[] }) {
  const [selected, setSelected] = useState<string>(designs[0] ? designName(designs[0]) : '')
  const current = designs.find((d) => designName(d) === selected) ?? designs[0]

  return (
    <section className="card space-y-5">
      <div>
        <h2 className="font-semibold">Who responds, by case design</h2>
        <p className="mt-1 text-sm text-muted">
          The people who messaged after a boost, split by gender and age. The design comes from the post caption. These are responses, not
          sales: orders don&apos;t record gender.
        </p>
      </div>

      {designs.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          No gender and age figures in this range yet. They are read from Meta with the ad figures, so they appear after the next sync.
        </p>
      ) : (
        <>
          <div className="table-shell">
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th>Design</th>
                    <th className="text-right">Spend</th>
                    <th className="text-right">Conversations</th>
                    <th className="text-right">From women</th>
                    <th className="text-right">Women: per conversation</th>
                    <th className="text-right">Men: per conversation</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {designs.map((design) => {
                    const name = designName(design)
                    const [women, men] = design.genders
                    const isSelected = current && name === designName(current)
                    return (
                      <tr key={name} className={isSelected ? 'bg-paper' : undefined}>
                        <td>
                          <button
                            type="button"
                            className={`text-left hover:underline ${isSelected ? 'font-semibold text-ink' : 'text-ink'}`}
                            onClick={() => setSelected(name)}
                            aria-pressed={isSelected}
                          >
                            {name}
                          </button>
                        </td>
                        <td className="text-right tabular-nums text-ink-soft">{formatUsd(design.spend)}</td>
                        <td className="text-right tabular-nums text-ink-soft">{formatCount(design.conversations)}</td>
                        <td className="text-right tabular-nums text-ink-soft">{share(women.shareOfConversations)}</td>
                        <td className="text-right tabular-nums text-ink-soft">{usdOrDash(women.costPerConversation)}</td>
                        <td className="text-right tabular-nums text-ink-soft">{usdOrDash(men.costPerConversation)}</td>
                        <td className="whitespace-nowrap text-ink-soft">{leanShort(design.lean)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {current && (
            <div className="space-y-3 border-t border-line pt-4">
              <h3 className="font-semibold text-ink">{designName(current)}</h3>
              <DesignDetail design={current} />
            </div>
          )}
        </>
      )}

      {unmatched.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-soft">
            {unmatched.length} {unmatched.length === 1 ? 'boost names' : 'boosts name'} no design in its caption
          </summary>
          <p className="mt-2 text-xs text-muted">
            Sales, giveaways and posts that call a design by a name it doesn&apos;t sell under. Naming the design in the caption, as sold in Blanxer, links
            future boosts.
          </p>
          <ul className="mt-2 space-y-1">
            {unmatched.map((boost) => (
              <li key={boost.adId} className="flex justify-between gap-4">
                <span className="truncate text-ink-soft" title={boost.caption}>{boost.caption || 'No caption'}</span>
                <span className="whitespace-nowrap tabular-nums text-muted">
                  {formatUsd(boost.spend)} · {formatCount(boost.conversations)} conversations
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="text-xs text-muted">
        Meta shows each boost mostly to the people who respond most cheaply, so compare the cost per conversation rather than the counts. Meta leaves
        out groups too small to report, and a suggestion needs at least {MIN_CONVERSATIONS} conversations.
      </p>
    </section>
  )
}
