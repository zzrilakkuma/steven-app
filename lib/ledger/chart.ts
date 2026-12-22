import { formatAmount, monthLabel } from './format'
import type { LoanPoint } from './payoff'
import { monthIndex, type TrendPoint } from './trendView'

// Geometry for the net worth line chart: everything the SVG needs, as numbers and strings, so the component
// only draws. Pure, so the odd cases (one point, a negative range, 50 points) are tested without a browser.

export type ChartSize = { width: number; height: number }
export type ChartLayout = {
  size: ChartSize
  plot: { left: number; right: number; top: number; bottom: number }
  yTicks: { value: number; y: number; label: string }[]
  xLabels: { x: number; text: string; anchor: 'start' | 'middle' | 'end' }[]
  /** One mark per recorded month on the baseline, so a skipped stretch reads as a gap. */
  xMarks: number[]
  dots: { x: number; y: number; month: string }[]
  /** Dots on every point only while they are far enough apart to read. */
  showDots: boolean
  /** SVG path through every point (skipped months do not break it); empty with fewer than two points. */
  path: string
}

const CHAR_W = 7.4 // 12px tabular digits
const TOP = 12
const BOTTOM = 30 // room for the month labels under the baseline
const RIGHT = 8
const DOT_INSET = 6 // keeps the end dots inside the plot
const LABEL_GAP = 8
const MAX_DOTS = 24

/** A round step (1, 2 or 5 times a power of ten) that puts about `target` intervals across `range`. */
export function niceStep(range: number, target = 3): number {
  const raw = Math.max(range, 1) / target
  const pow = 10 ** Math.floor(Math.log10(raw))
  const f = raw / pow
  const mult = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10
  return Math.max(1, mult * pow)
}

/** Round values that cover [min, max]. Zero is one of them whenever the range crosses it. */
export function niceTicks(min: number, max: number): number[] {
  let lo = min
  let hi = max
  if (lo === hi) {
    const pad = Math.max(1, Math.abs(lo) * 0.1)
    lo -= pad
    hi += pad
  }
  const step = niceStep(hi - lo)
  const ticks: number[] = []
  for (let v = Math.floor(lo / step) * step; ; v += step) {
    ticks.push(v)
    if (v >= hi) break
  }
  return ticks
}

const linePath = (dots: { x: number; y: number }[]) => (dots.length < 2 ? '' : dots.map((d, i) => `${i === 0 ? 'M' : 'L'}${d.x} ${d.y}`).join(' '))

const r1 = (n: number) => Math.round(n * 10) / 10

type Placed = { x: number; text: string; anchor: 'start' | 'middle' | 'end'; from: number; to: number }
function place(x: number, text: string, anchor: Placed['anchor']): Placed {
  const w = text.length * CHAR_W
  const from = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
  return { x, text, anchor, from, to: from + w }
}

/** First and last month always; each January in between as a year, unless it would touch another label. */
function monthLabels(points: TrendPoint[], xOf: (x: number) => number): ChartLayout['xLabels'] {
  const first = points[0]
  const last = points[points.length - 1]
  if (points.length === 1) return [place(xOf(first.x), monthLabel(first.month), 'middle')]
  const lo = monthIndex(first.month)
  const hi = monthIndex(last.month)
  const ends = [place(xOf(first.x), monthLabel(first.month), 'start'), place(xOf(last.x), monthLabel(last.month), 'end')]
  const kept: Placed[] = [ends[0]]
  for (let idx = lo + 1; idx < hi; idx++) {
    if (idx % 12 !== 0) continue
    const cand = place(xOf((idx - lo) / (hi - lo)), String(Math.floor(idx / 12)), 'middle')
    if ([...kept, ends[1]].every((k) => cand.to + LABEL_GAP <= k.from || cand.from >= k.to + LABEL_GAP)) kept.push(cand)
  }
  kept.push(ends[1])
  return kept.map(({ x, text, anchor }) => ({ x: r1(x), text, anchor }))
}

/** `floor` stretches the scale down to a value even when no point is that low. */
export function layoutChart(points: TrendPoint[], size: ChartSize, floor = Infinity): ChartLayout {
  if (points.length === 0) throw new Error('no points to chart')
  const nets = points.map((p) => p.net)
  const ticks = niceTicks(Math.min(floor, ...nets), Math.max(...nets))
  const labels = ticks.map((v) => formatAmount(v))
  const left = Math.ceil(Math.max(...labels.map((l) => l.length)) * CHAR_W) + 12
  const plot = { left, right: size.width - RIGHT, top: TOP, bottom: size.height - BOTTOM }
  const lowest = ticks[0]
  const highest = ticks[ticks.length - 1]
  const yOf = (v: number) => plot.bottom - ((v - lowest) / (highest - lowest)) * (plot.bottom - plot.top)
  const xOf = (x: number) => plot.left + DOT_INSET + x * (plot.right - plot.left - DOT_INSET * 2)

  const dots = points.map((p) => ({ x: r1(xOf(p.x)), y: r1(yOf(p.net)), month: p.month }))
  return {
    size,
    plot,
    yTicks: ticks.map((value, i) => ({ value, y: r1(yOf(value)), label: labels[i] })),
    xLabels: monthLabels(points, xOf),
    xMarks: dots.map((d) => d.x),
    dots,
    showDots: points.length <= MAX_DOTS,
    path: linePath(dots),
  }
}

export type PayoffChartLayout = Pick<ChartLayout, 'plot' | 'yTicks' | 'xLabels'> & {
  /** One mark per closed month; the estimated months have none. */
  xMarks: number[]
  /** What was recorded, and the same line closed down to the baseline. Empty with a single month. */
  past: string
  pastArea: string
  /** What is estimated, starting from the last recorded month. Empty without an estimate. */
  future: string
  now: { x: number; y: number }
  /** Where the estimate reaches 0; null without one. */
  end: { x: number; y: number } | null
}

/** Balances still owed: recorded months, then the estimate down to 0, on one real time axis that starts at 0. */
export function layoutPayoffChart(history: LoanPoint[], forecast: LoanPoint[], size: ChartSize): PayoffChartLayout {
  const all = [...history, ...forecast]
  const first = monthIndex(all[0].month)
  const span = monthIndex(all[all.length - 1].month) - first
  const points = all.map((p) => ({ month: p.month, net: p.amount, x: span === 0 ? 0.5 : (monthIndex(p.month) - first) / span }))
  const { plot, yTicks, xLabels, dots } = layoutChart(points, size, 0)
  const recorded = dots.slice(0, history.length)
  const past = linePath(recorded)
  const now = recorded[recorded.length - 1]
  return {
    plot,
    yTicks,
    xLabels,
    xMarks: recorded.map((d) => d.x),
    past,
    pastArea: past && `${past} L${now.x} ${plot.bottom} L${recorded[0].x} ${plot.bottom} Z`,
    future: linePath(dots.slice(history.length - 1)),
    now,
    end: forecast.length > 0 ? dots[dots.length - 1] : null,
  }
}
