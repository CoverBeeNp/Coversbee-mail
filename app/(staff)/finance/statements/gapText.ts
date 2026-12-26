import { formatRupees } from '@/lib/format'

// How much more or less the bank holds than our data says it should.
export function gapText(difference: number): string {
  const size = formatRupees(Math.round(Math.abs(difference)))
  return Math.round(difference) === 0 ? 'To the rupee' : `${size} ${difference > 0 ? 'more' : 'less'} in the bank`
}
