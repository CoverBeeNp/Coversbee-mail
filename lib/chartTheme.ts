// One palette for every chart. Validated for colour blindness and contrast with
// the dataviz checks: the three series pass, and gold relies on the legend and
// tooltips for contrast. Colour follows the measure, so revenue is always gold,
// whichever chart it appears in. Keep these in step with app/globals.css.
export const CHART = {
  revenue: '#e29a1e',
  expenses: '#9a4f2e',
  profit: '#0d9488',
  // Ad spend, added 2026-12-11. Passes the same checks next to the three above.
  ads: '#3b5bdb',
  // Who responds to boosts, added 2026-12-12. A pair for their own charts only:
  // passes the dataviz checks together (colour-blind ΔE 9.8, contrast 3:1 or more).
  women: '#c2417a',
  men: '#0b7fa6',
  // Counts of orders and customers, added 2026-12-25, so gold always means money
  // in. Three steps of one neutral: passes the ordinal checks. The light steps
  // need a legend and a table view.
  count: '#3a372f',
  countMid: '#857f71',
  countLight: '#b9b2a3',
  // Lost orders and months in the red. Same red as --negative.
  loss: '#b42318',
  lossLight: '#e08a80',
  grid: '#e7e4dc',
  axis: '#746f63',
  surface: '#ffffff',
} as const

// Map and grid shading, light to dark, one hue per measure. Each passes the
// ordinal checks on white, added 2026-12-25.
export const SHADES = {
  count: ['#b9b2a3', '#948d7d', '#706a5d', '#504a3f', '#2f2c25'],
  revenue: ['#dda038', '#bd7d16', '#9a610e', '#754607', '#4f2f03'],
  // Slow stock by how long since it sold, added 2026-12-27.
  slow: ['#d39a7e', '#b56a45', '#7a3a1f'],
  loss: ['#e08a80', '#cf5f52', '#b03226', '#861f15', '#5a110b'],
} as const

export const AXIS_TICK = { fill: CHART.axis, fontSize: 12 }
export const MAX_BAR = 24
export const BAR_RADIUS_TOP: [number, number, number, number] = [4, 4, 0, 0]
