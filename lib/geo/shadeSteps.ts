function roundDown(value: number): number {
  const unit = 10 ** Math.floor(Math.log10(value))
  const lead = value / unit
  return (lead >= 5 ? 5 : lead >= 2 ? 2 : 1) * unit
}

// Where each shade starts, for figures where one place dwarfs the rest: every
// step is about four times the one before, on round numbers. The first step
// starts at anything above zero.
export function shadeSteps(max: number, steps = 5): number[] {
  if (max <= 0) return [0]
  const starts = Array.from({ length: steps - 1 }, (_, i) => roundDown(max / 4 ** (steps - 1 - i))).filter((start) => start > 1)
  return [0, ...new Set(starts)]
}

// The step a value falls in, or null for none at all.
export function shadeOf(value: number, starts: number[]): number | null {
  return value <= 0 ? null : starts.findLastIndex((start) => value >= start)
}
