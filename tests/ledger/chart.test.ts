import { describe, expect, it } from 'vitest'
import { layoutChart, niceStep, niceTicks } from '@/lib/ledger/chart'
import { buildTrendView } from '@/lib/ledger/trendView'

const SIZE = { width: 356, height: 196 }
const points = (nets: [string, number][]) => buildTrendView(nets.map(([month, net]) => ({ month, closedOn: null, assets: Math.max(net, 0), liabilities: Math.max(-net, 0), net }))).points

describe('niceTicks', () => {
  it('uses round values that cover the range', () => {
    expect(niceTicks(12_000, 98_000)).toEqual([0, 50_000, 100_000])
  })

  it('includes zero when the range crosses it', () => {
    const t = niceTicks(-589_008, 310_000)
    expect(t).toContain(0)
    expect(t[0]).toBeLessThanOrEqual(-589_008)
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(310_000)
  })

  it('opens a range around a single value', () => {
    const t = niceTicks(5000, 5000)
    expect(t.length).toBeGreaterThanOrEqual(2)
    expect(t[0]).toBeLessThan(5000)
    expect(t[t.length - 1]).toBeGreaterThan(5000)
  })

  it('copes with a value of zero', () => {
    expect(niceTicks(0, 0).length).toBeGreaterThanOrEqual(2)
    expect(niceStep(0)).toBeGreaterThanOrEqual(1)
  })
})

describe('layoutChart', () => {
  it('draws one dot and no line for a single point, with its month centred', () => {
    const l = layoutChart(points([['2026-10-01', 123_000]]), SIZE)
    expect(l.path).toBe('')
    expect(l.dots).toHaveLength(1)
    expect(l.xLabels).toEqual([expect.objectContaining({ text: '2026/10', anchor: 'middle' })])
  })

  it('connects every point and keeps all of them inside the plot', () => {
    const l = layoutChart(points([['2026-01-01', 10], ['2026-03-01', -40], ['2026-12-01', 25]]), SIZE)
    expect(l.path.startsWith('M')).toBe(true)
    expect(l.path.match(/L/g)).toHaveLength(2)
    for (const d of l.dots) {
      expect(d.x).toBeGreaterThanOrEqual(l.plot.left)
      expect(d.x).toBeLessThanOrEqual(l.plot.right)
      expect(d.y).toBeGreaterThanOrEqual(l.plot.top)
      expect(d.y).toBeLessThanOrEqual(l.plot.bottom)
    }
  })

  it('puts the higher value higher up, across a sign change, with a zero line', () => {
    const l = layoutChart(points([['2026-01-01', -500_000], ['2026-02-01', 300_000]]), SIZE)
    expect(l.dots[1].y).toBeLessThan(l.dots[0].y)
    const zero = l.yTicks.find((t) => t.value === 0)
    expect(zero?.label).toBe('0')
    expect(l.yTicks[0].label.startsWith('−')).toBe(true)
  })

  it('leaves the gap of a skipped stretch in the x spacing', () => {
    const l = layoutChart(points([['2026-01-01', 1], ['2026-02-01', 2], ['2026-09-01', 3], ['2026-10-01', 4]]), SIZE)
    const [a, b, c, d] = l.dots.map((x) => x.x)
    expect(c - b).toBeGreaterThan((b - a) * 6)
    expect(d - c).toBeCloseTo(b - a, 0)
  })

  it('stays readable with 50 points: no dots, year labels that do not touch', () => {
    const months = Array.from({ length: 50 }, (_, i) => `${2022 + Math.floor((i + 9) / 12)}-${String(((i + 9) % 12) + 1).padStart(2, '0')}-01`)
    const l = layoutChart(points(months.map((m, i) => [m, (i - 20) * 30_000] as [string, number])), SIZE)
    expect(l.dots).toHaveLength(50)
    expect(l.showDots).toBe(false)
    const w = 7.4
    const spans = l.xLabels.map((x) => {
      const width = x.text.length * w
      const from = x.anchor === 'start' ? x.x : x.anchor === 'end' ? x.x - width : x.x - width / 2
      return [from, from + width]
    })
    for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBeGreaterThanOrEqual(spans[i - 1][1])
    expect(spans[0][0]).toBeGreaterThanOrEqual(0)
    expect(spans[spans.length - 1][1]).toBeLessThanOrEqual(SIZE.width)
    expect(l.xLabels.map((x) => x.text)).toContain('2024')
  })

  it('shows dots while there are few points', () => {
    expect(layoutChart(points([['2026-01-01', 1], ['2026-02-01', 2]]), SIZE).showDots).toBe(true)
  })

  it('refuses an empty list', () => {
    expect(() => layoutChart([], SIZE)).toThrow()
  })
})
