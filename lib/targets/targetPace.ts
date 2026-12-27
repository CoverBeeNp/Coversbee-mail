import { lastDayOf } from '@/lib/statements/monthKey'

export type TargetPace = {
  percent: number
  // Where even sales through the month would be after the days finished so far.
  expected: number
  state: 'reached' | 'on_pace' | 'behind'
  remaining: number
  // Today included.
  daysLeft: number
  perDay: number
  averagePerDay: number
}

// `today` is the Nepal date, as YYYY-MM-DD. Today isn't over, so it counts as
// a day left and not as one already due.
export function targetPace(target: number, soFar: number, today: string): TargetPace {
  const day = Number(today.slice(8, 10))
  const days = Number(lastDayOf(today.slice(0, 7)).slice(8, 10))
  const expected = (target * (day - 1)) / days
  const remaining = Math.max(0, target - soFar)
  const daysLeft = days - day + 1
  return {
    percent: target > 0 ? (soFar / target) * 100 : 0,
    expected,
    state: remaining === 0 ? 'reached' : soFar >= expected ? 'on_pace' : 'behind',
    remaining,
    daysLeft,
    perDay: remaining / daysLeft,
    averagePerDay: soFar / day,
  }
}
