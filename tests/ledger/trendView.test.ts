import { describe, expect, it } from 'vitest'
import { buildTrendView, monthIndex } from '@/lib/ledger/trendView'

const t = (month: string, assets: number, liabilities: number, closedOn: string | null = null) => ({ month, closedOn, assets, liabilities, net: assets - liabilities })

describe('buildTrendView', () => {
  it('is empty with no months', () => {
    expect(buildTrendView([])).toEqual({ points: [], rows: [], empty: true })
  })

  it('puts one month in the middle', () => {
    const v = buildTrendView([t('2026-10-01', 500, 200)])
    expect(v.points).toEqual([{ month: '2026-10-01', net: 300, x: 0.5 }])
    expect(v.rows).toHaveLength(1)
    expect(v.empty).toBe(false)
  })

  it('spaces months on a real time axis, so a skipped stretch leaves a gap', () => {
    const v = buildTrendView([t('2026-01-01', 100, 0), t('2026-02-01', 110, 0), t('2026-05-01', 150, 0), t('2026-07-01', 170, 0)])
    // 6 months from first to last: Feb is 1/6 along, May is 4/6
    expect(v.points.map((p) => p.x)).toEqual([0, 1 / 6, 4 / 6, 1])
  })

  it('sorts oldest first for the chart and newest first for the list, whatever order it arrives in', () => {
    const v = buildTrendView([t('2026-03-01', 3, 0), t('2026-01-01', 1, 0), t('2026-02-01', 2, 0)])
    expect(v.points.map((p) => p.month)).toEqual(['2026-01-01', '2026-02-01', '2026-03-01'])
    expect(v.rows.map((r) => r.month)).toEqual(['2026-03-01', '2026-02-01', '2026-01-01'])
  })

  it('keeps a negative net worth negative and lists assets and liabilities beside it', () => {
    const v = buildTrendView([t('2026-01-01', 100, 700), t('2026-02-01', 900, 100)])
    expect(v.rows[1]).toEqual({ month: '2026-01-01', closedOn: null, assets: 100, liabilities: 700, net: -600 })
    expect(v.points[0].net).toBe(-600)
  })

  it('counts months across a year end', () => {
    expect(monthIndex('2027-01-01') - monthIndex('2026-12-01')).toBe(1)
    const v = buildTrendView([t('2026-12-01', 1, 0), t('2027-02-01', 2, 0)])
    expect(v.points.map((p) => p.x)).toEqual([0, 1])
  })

  it('carries closedOn onto each row, null for a month never closed', () => {
    const v = buildTrendView([t('2026-01-01', 1, 0, '2026-01-31'), t('2026-02-01', 2, 0)])
    expect(v.rows.map((r) => r.closedOn)).toEqual([null, '2026-01-31'])
  })
})
