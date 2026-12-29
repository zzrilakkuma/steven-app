import { describe, expect, it } from 'vitest'
import type { RecurringRow } from '@/lib/ledger/recurringView'
import { buildSpendingView, percentLabel } from '@/lib/ledger/spendingView'

let n = 0
const row = (over: Partial<RecurringRow>): RecurringRow => ({
  id: ++n,
  name: '影音',
  category: '訂閱',
  amount: 100,
  payFrom: null,
  accountId: null,
  accountName: null,
  startMonth: '2026-01-01',
  endMonth: null,
  ...over,
})
const M = '2026-12-01'
const P = '2026-10-01'
const amounts = (rows: RecurringRow[]) => Object.fromEntries(buildSpendingView(rows, M, null).rows.map((r) => [r.category, r.amount]))

describe('buildSpendingView', () => {
  it('shows rent and dental rows filed under 訂閱 as 居住 and 醫療', () => {
    const names = ['房租', '車位租金', '牙套分期', '牙醫', '甲診所', '醫療分期', '影音']
    expect(amounts(names.map((name) => row({ name, amount: 10 })))).toEqual({ 居住: 20, 醫療: 40, 訂閱: 10 })
  })

  it('leaves the same words alone in any other category', () => {
    expect(amounts([row({ name: '醫療險', category: '保險' }), row({ name: '房租險', category: '保險' })])).toEqual({ 保險: 200 })
  })

  it('counts a row on its start month and on its end month, not before or after', () => {
    const rows = [
      row({ category: 'a', amount: 1, startMonth: M }),
      row({ category: 'b', amount: 2, endMonth: M }),
      row({ category: 'c', amount: 4, startMonth: '2027-01-01' }),
      row({ category: 'd', amount: 8, endMonth: '2026-11-01' }),
    ]
    expect(amounts(rows)).toEqual({ a: 1, b: 2 })
  })

  it('gives each category its share of the total, biggest first', () => {
    const v = buildSpendingView([row({ category: '公益', amount: 25 }), row({ category: '保險', amount: 75 })], M, null)
    expect(v.total).toBe(100)
    expect(v.rows.map((r) => [r.category, r.share])).toEqual([
      ['保險', 0.75],
      ['公益', 0.25],
    ])
  })

  it('has nothing to compare with when there is only one month', () => {
    const v = buildSpendingView([row({})], M, null)
    expect(v.previous).toBeNull()
    expect(v.rows[0]).toMatchObject({ delta: null, previousAmount: null })
  })

  it('compares an amount that changed by splitting the row', () => {
    const rows = [row({ name: '房租', amount: 6000, endMonth: '2026-11-01' }), row({ name: '房租', amount: 5500, startMonth: M })]
    const v = buildSpendingView(rows, M, P)
    expect(v.previous).toEqual({ month: P, total: 6000 })
    expect(v.rows).toMatchObject([{ category: '居住', amount: 5500, share: 1, delta: -500, previousAmount: 6000 }])
  })

  it('keeps a category that is gone and marks a new one, gone ones after those still paid', () => {
    const rows = [
      row({ category: '學習', amount: 300, endMonth: P }),
      row({ category: '公益', amount: 900, endMonth: P }),
      row({ category: '保險', amount: 50, startMonth: M }),
    ]
    expect(buildSpendingView(rows, M, P).rows).toMatchObject([
      { category: '保險', amount: 50, share: 1, delta: 50, previousAmount: 0 },
      { category: '公益', amount: 0, share: 0, delta: -900, previousAmount: 900 },
      { category: '學習', amount: 0, share: 0, delta: -300, previousAmount: 300 },
    ])
  })

  it('orders equal amounts by what was paid last time', () => {
    const rows = [row({ category: '公益', amount: 10, startMonth: M }), row({ category: '保險', amount: 10 })]
    expect(buildSpendingView(rows, M, P).rows.map((r) => r.category)).toEqual(['保險', '公益'])
  })

  it('keeps shares at 0 when everything stopped', () => {
    const v = buildSpendingView([row({ endMonth: P })], M, P)
    expect(v.total).toBe(0)
    expect(v.rows.map((r) => r.share)).toEqual([0])
  })

  it('has no rows with nothing to pay, or only zero amounts', () => {
    expect(buildSpendingView([], M, P)).toEqual({ month: M, total: 0, previous: { month: P, total: 0 }, rows: [] })
    expect(buildSpendingView([row({ amount: 0 })], M, P).rows).toEqual([])
  })
})

describe('the payments inside a category', () => {
  const items = (rows: RecurringRow[], category: string, previousMonth: string | null = P) =>
    buildSpendingView(rows, M, previousMonth).rows.find((r) => r.category === category)?.items

  it('lists each payment with its change, biggest first, stopped ones last', () => {
    const rows = [
      row({ name: '新聞', amount: 400, endMonth: P }),
      row({ name: '雲端', amount: 90, startMonth: M }),
      row({ name: '影音', amount: 99, endMonth: '2026-11-01' }),
      row({ name: '影音', amount: 120, startMonth: M }),
      row({ name: '音樂', amount: 149 }),
    ]
    expect(items(rows, '訂閱')).toEqual([
      { name: '音樂', amount: 149, delta: 0, previousAmount: 149 },
      { name: '影音', amount: 120, delta: 21, previousAmount: 99 },
      { name: '雲端', amount: 90, delta: 90, previousAmount: 0 },
      { name: '新聞', amount: 0, delta: -400, previousAmount: 400 },
    ])
  })

  it('puts rent and dental payments where the chart counts them, not under 訂閱', () => {
    const rows = [row({ name: '房租', amount: 5500 }), row({ name: '牙套分期', amount: 3000 }), row({ name: '影音' })]
    expect(items(rows, '居住')?.map((i) => i.name)).toEqual(['房租'])
    expect(items(rows, '醫療')?.map((i) => i.name)).toEqual(['牙套分期'])
    expect(items(rows, '訂閱')?.map((i) => i.name)).toEqual(['影音'])
  })

  it('shows changes that cancel out inside a category whose total stayed the same', () => {
    const rows = [row({ name: '甲', amount: 50, endMonth: P }), row({ name: '乙', amount: 50, startMonth: M })]
    expect(buildSpendingView(rows, M, P).rows[0].delta).toBe(0)
    expect(items(rows, '訂閱')?.map((i) => i.delta)).toEqual([50, -50])
  })

  it('counts two payments of the same name as one, and leaves out zero amounts', () => {
    const rows = [row({ amount: 100 }), row({ amount: 30, startMonth: '2026-02-01' }), row({ name: '免費', amount: 0 })]
    expect(items(rows, '訂閱')).toEqual([{ name: '影音', amount: 130, delta: 0, previousAmount: 130 }])
  })

  it('has nothing to compare with when there is only one month', () => {
    expect(items([row({})], '訂閱', null)).toEqual([{ name: '影音', amount: 100, delta: null, previousAmount: null }])
  })
})

describe('percentLabel', () => {
  it('rounds, and never shows a payment as 0%', () => {
    expect(percentLabel(0.646)).toBe('65%')
    expect(percentLabel(0.004)).toBe('不到 1%')
    expect(percentLabel(0.005)).toBe('1%')
    expect(percentLabel(0)).toBe('0%')
  })
})
