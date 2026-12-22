import { type MonthTotals } from './totals'

// The trend screen renders a TrendView and nothing else. It is built by a pure function from the per-snapshot
// totals that totals.ts `trend` returns, so the chart and the month list share one rule.

/** Months are 'YYYY-MM-01' strings; this counts them on one line so the chart can space them in real time. */
export function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1
}

/** 'YYYY-MM-01' moved `n` months on. */
export function addMonths(month: string, n: number): string {
  const i = monthIndex(month) + n
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`
}

/** `x` runs from 0 (first recorded month) to 1 (last), in proportion to calendar months. One point sits at 0.5. */
export type TrendPoint = { month: string; net: number; x: number }
/** closedOn: Taipei date the month was closed ('YYYY-MM-DD'), null if never. */
export type TrendRow = { month: string; closedOn: string | null; assets: number; liabilities: number; net: number }

export type TrendView = {
  /** Oldest first, one per recorded month. A skipped month has no point but still takes up room on x. */
  points: TrendPoint[]
  /** Newest first. */
  rows: TrendRow[]
  empty: boolean
}

export function buildTrendView(totals: ({ month: string; closedOn: string | null } & MonthTotals)[]): TrendView {
  const sorted = [...totals].sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0))
  if (sorted.length === 0) return { points: [], rows: [], empty: true }
  const first = monthIndex(sorted[0].month)
  const span = monthIndex(sorted[sorted.length - 1].month) - first
  const points = sorted.map((t) => ({ month: t.month, net: t.net, x: span === 0 ? 0.5 : (monthIndex(t.month) - first) / span }))
  const rows = sorted.map(({ month, closedOn, assets, liabilities, net }) => ({ month, closedOn, assets, liabilities, net })).reverse()
  return { points, rows, empty: false }
}
