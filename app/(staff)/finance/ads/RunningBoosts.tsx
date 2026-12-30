import type { RunningBoost } from '@/lib/ads/runningBoosts'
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
  return (
    <ChartCard title="Boosts running now" takeaway={average !== null && takeaway(boosts, average)}>
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Post</th>
              {designs && <th className="max-xl:hidden">Design</th>}
              <th className="max-xl:hidden">Started</th>
              <th className="num max-xl:hidden">Spend</th>
              <th className="num max-xl:hidden">Conversations</th>
              <th className="num">Each</th>
              <th>What to do</th>
            </tr>
          </thead>
          <tbody>
            {boosts.map((boost) => (
              <tr key={boost.adId}>
                <td className="max-w-32 text-ink md:max-w-xs" title={boost.name}>
                  <span className="block truncate">{boost.name}</span>
                  <span className="block text-xs text-muted xl:hidden">Since {formatDate(boost.firstDay)}, {formatUsd(boost.spend)}</span>
                </td>
                {designs && <td className="whitespace-nowrap text-ink-soft max-xl:hidden">{designs[boost.adId] ?? '—'}</td>}
                <td className="whitespace-nowrap text-ink-soft max-xl:hidden">{formatDate(boost.firstDay)}</td>
                <td className="num text-ink-soft max-xl:hidden">{formatUsd(boost.spend)}</td>
                <td className="num text-ink-soft max-xl:hidden">{formatCount(boost.conversations)}</td>
                <td className="num text-ink-soft">{boost.costPerConversation === null ? '—' : formatUsd(boost.costPerConversation)}</td>
                <td className={SIGN[boost.sign].className}>{SIGN[boost.sign].text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ChartCard>
  )
}
