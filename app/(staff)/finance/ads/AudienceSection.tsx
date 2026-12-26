'use client'

import { useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { GENDER_LABEL, GENDERS, MIN_CONVERSATIONS, type AgeFigures, type DesignAudience, type Lean } from '@/lib/ads/audience'
import { AXIS_TICK, BAR_RADIUS_TOP, CHART, MAX_BAR } from '@/lib/chartTheme'
import { formatCount, formatUsd } from '@/lib/format'
import { ratio } from '@/lib/ads/adInsights'
import { BarList, CHART_CURSOR, ChartCard, ChartLegend, ChartTip, Choice } from '../../charts/parts'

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

// A short answer for the table; the full sentence sits by the chart.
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
  // With nobody of the other gender there is no cost to compare against.
  if (women.costPerConversation === null || men.costPerConversation === null) {
    const [cost, others] = lean.gender === 'female' ? [women.costPerConversation, 'men'] : [men.costPerConversation, 'women']
    return `Lean towards ${who}${age}: conversations cost ${usdOrDash(cost)} each, and none came from ${others}.`
  }
  return `Lean towards ${who}${age}: their conversations cost ${Math.round(lean.cheaperBy * 100)}% less (${costs}).`
}

type AgeDatum = AgeFigures & { label: string }
const COLOR = { female: CHART.women, male: CHART.men }

function DesignDetail({ design, sold }: { design: DesignAudience; sold: number | null }) {
  const ages: AgeDatum[] = design.ages.filter((a) => a.age !== 'Unknown').map((a) => ({ ...a, label: ageLabel(a.age) }))

  return (
    <div className="min-w-0 space-y-5" aria-live="polite">
      <div>
        <h4 className="text-xl font-bold text-ink">{designName(design)}</h4>
        <p className="mt-1 text-sm text-ink-soft">
          {formatUsd(design.spend)} spent for {formatCount(design.conversations)} conversations.
          {sold !== null && ` ${formatCount(sold)} sold in the same dates, from ads or not.`}
        </p>
        <p className="mt-2 max-w-prose text-sm text-ink-soft">{leanSentence(design)}</p>
      </div>
      <div>
        <p className="mb-1 text-sm font-semibold text-ink">Cost per conversation</p>
        <BarList
          color={CHART.ads}
          rows={design.genders.map((g) => ({
            label: GENDER_LABEL[g.gender],
            value: g.costPerConversation ?? 0,
            display: usdOrDash(g.costPerConversation),
            detail: `${formatCount(g.conversations)} conversations, ${share(g.shareOfConversations)}`,
            color: COLOR[g.gender],
          }))}
        />
      </div>
      {ages.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Conversations by age</p>
          <ChartLegend series={GENDERS.map((g) => ({ label: GENDER_LABEL[g], color: COLOR[g] }))} />
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={ages} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
              <CartesianGrid vertical={false} stroke={CHART.grid} />
              <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.grid }} />
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} allowDecimals={false} />
              <Tooltip
                cursor={CHART_CURSOR}
                content={<ChartTip<AgeDatum> title={(d) => `Aged ${d.label}`} rows={(d) => [
                  ...GENDERS.map((g) => ({ label: GENDER_LABEL[g], value: formatCount(d[g]), color: COLOR[g] })),
                  { label: 'Cost each', value: usdOrDash(d.costPerConversation) },
                ]} />}
              />
              {GENDERS.map((g) => <Bar key={g} dataKey={g} fill={COLOR[g]} radius={BAR_RADIUS_TOP} maxBarSize={MAX_BAR} isAnimationActive={false} />)}
            </BarChart>
          </ResponsiveContainer>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-ink-soft">Figures by age</summary>
            <div className="table-shell mt-2">
              <table>
                <thead><tr><th>Age</th><th className="num">Women</th><th className="num">Men</th><th className="num">Spend</th><th className="num">Cost each</th></tr></thead>
                <tbody>
                  {design.ages.map((a) => (
                    <tr key={a.age}>
                      <td className="text-ink">{ageLabel(a.age)}</td>
                      <td className="num text-ink-soft">{formatCount(a.female)}</td>
                      <td className="num text-ink-soft">{formatCount(a.male)}</td>
                      <td className="num text-ink-soft">{formatUsd(a.spend)}</td>
                      <td className="num text-ink-soft">{usdOrDash(a.costPerConversation)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </div>
  )
}

const DESIGNS_SHOWN = 10

type Rank = 'cheapest' | 'conversations' | 'spend'
const RANKS: { key: Rank; label: string }[] = [
  { key: 'cheapest', label: 'Cheapest' },
  { key: 'conversations', label: 'Conversations' },
  { key: 'spend', label: 'Spend' },
]

function ranked(designs: DesignAudience[], rank: Rank): DesignAudience[] {
  if (rank !== 'cheapest') return [...designs].sort((a, b) => b[rank] - a[rank])
  // A cost from a handful of conversations is luck, so those go last.
  const few = (d: DesignAudience) => (d.conversations < MIN_CONVERSATIONS ? 1 : 0)
  return [...designs].sort((a, b) => few(a) - few(b) || (costEach(a) ?? Infinity) - (costEach(b) ?? Infinity))
}

function costEach(design: DesignAudience): number | null {
  return ratio(design.spend, design.conversations)
}

// Who responded to boosts for each case design: the design is read from the
// post caption, and the figures are Meta's split by gender and age band.
export function AudienceSection({ designs, unmatched, soldByDesign }: { designs: DesignAudience[]; unmatched: UnmatchedBoost[]; soldByDesign: Record<string, number> | null }) {
  const [rank, setRank] = useState<Rank>('cheapest')
  const [selected, setSelected] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const sorted = ranked(designs, rank)
  const current = designs.find((d) => designName(d) === selected) ?? designs[0]
  const soldOf = (design: DesignAudience) => (design.product === null || !soldByDesign ? null : (soldByDesign[design.product] ?? 0))
  const best = ranked(designs.filter((d) => d.product !== null && d.conversations >= MIN_CONVERSATIONS), 'cheapest')[0]

  return (
    <ChartCard
      title="Which designs get people talking, and who"
      takeaway={best && `${designName(best)} brings conversations for the least, ${usdOrDash(costEach(best))} each. Press a design to see who messages about it.`}
      controls={<Choice label="Rank designs by" options={RANKS} value={rank} onChange={setRank} />}
      empty={designs.length === 0 && 'No gender and age figures in this range yet. They are read from Meta with the ad figures, so they appear after the next sync.'}
      table={{
        columns: ['Design', 'Spend', 'Conversations', 'Cost each', 'Sold', 'From women', 'Women, cost each', 'Men, cost each', 'Target'],
        rows: sorted.map((d) => {
          const [women, men] = d.genders
          const sold = soldOf(d)
          return [designName(d), formatUsd(d.spend), formatCount(d.conversations), usdOrDash(costEach(d)), sold === null ? '—' : formatCount(sold), share(women.shareOfConversations), usdOrDash(women.costPerConversation), usdOrDash(men.costPerConversation), leanShort(d.lean)]
        }),
      }}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-sm text-ink-soft">{rank === 'cheapest' ? 'Ad cost per conversation, lowest first' : rank === 'spend' ? 'Ad spend' : 'Conversations started'}</p>
          <BarList
              color={CHART.ads}
              selected={current && designName(current)}
              onSelect={setSelected}
              rows={(showAll ? sorted : sorted.slice(0, DESIGNS_SHOWN)).map((d) => {
                // No bar for a cost that rests on a handful of conversations.
                const value = rank !== 'cheapest' ? d[rank] : d.conversations < MIN_CONVERSATIONS ? 0 : (costEach(d) ?? 0)
                return {
                  label: designName(d),
                  value,
                  display: rank === 'conversations' ? formatCount(value) : rank === 'spend' ? formatUsd(value) : usdOrDash(costEach(d)),
                  detail: d.conversations < MIN_CONVERSATIONS ? 'Too few to say' : rank === 'cheapest' ? `${formatCount(d.conversations)} conversations` : `${usdOrDash(costEach(d))} each`,
                }
              })}
            />
            {sorted.length > DESIGNS_SHOWN && (
              <button type="button" className="text-link mt-3 text-sm" onClick={() => setShowAll((on) => !on)}>
                {showAll ? 'Show fewer' : `Show all ${sorted.length} designs`}
              </button>
            )}
        </div>
        {current && <DesignDetail design={current} sold={soldOf(current)} />}
      </div>

      {unmatched.length > 0 && (
        <details className="mt-5 text-sm">
          <summary className="cursor-pointer text-ink-soft">
            {unmatched.length} {unmatched.length === 1 ? 'boost names' : 'boosts name'} no design in its caption
          </summary>
          <p className="mt-2 max-w-prose text-muted">
            Sales, giveaways and posts that call a design by a name it doesn&apos;t sell under. Naming the design in the caption, as sold in Blanxer, links
            future boosts.
          </p>
          <ul className="mt-2 space-y-1">
            {unmatched.map((boost) => (
              <li key={boost.adId} className="flex justify-between gap-4">
                <span className="truncate text-ink-soft" title={boost.caption}>{boost.caption || 'No caption'}</span>
                <span className="whitespace-nowrap tabular-nums text-muted">{formatUsd(boost.spend)}, {formatCount(boost.conversations)} conversations</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-4 max-w-prose text-xs text-muted">
        These are people who messaged, not buyers: orders don&apos;t record gender. Meta shows each boost mostly to whoever responds most cheaply, so compare
        the cost rather than the counts. A suggestion needs at least {MIN_CONVERSATIONS} conversations.
      </p>
    </ChartCard>
  )
}
