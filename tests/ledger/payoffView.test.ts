import { describe, expect, it } from 'vitest'
import { layoutPayoffChart } from '@/lib/ledger/chart'
import { buildPayoffView, durationLabel, type PayoffAccount, type PayoffInput } from '@/lib/ledger/payoffView'
import { addMonths } from '@/lib/ledger/trendView'

const account = (id: number, name: string, more: Partial<PayoffAccount> = {}): PayoffAccount => ({
  id, name, side: 'liability', category: '貸款', sortOrder: id, termMonths: null, firstPaymentMonth: null, ...more,
})
/** Balances by account id, one per month from 2026-01; null = no row that month. */
const input = (accounts: PayoffAccount[], balances: Record<number, (number | null)[]>, recurring: PayoffInput['recurring'] = []): PayoffInput => ({
  accounts,
  recurring,
  closedMonths: Array.from({ length: Math.max(...Object.values(balances).map((b) => b.length)) }, (_, i) => ({
    month: addMonths('2026-01-01', i),
    balances: Object.entries(balances).flatMap(([id, b]) => (b[i] == null ? [] : [{ accountId: Number(id), amount: b[i]! }])),
  })),
})
const build = (...args: Parameters<typeof input>) => buildPayoffView(input(...args))!

const A = account(1, '甲')
const B = account(2, '乙')

describe('buildPayoffView', () => {
  it('ends the total when the last loan ends, and adds the estimates up on the way', () => {
    const v = build([A, B], { 1: [50_000, 40_000, 30_000], 2: [100_000, 90_000, 80_000] })
    expect(v.loans.map((l) => l.when)).toEqual(['2026/06', '2026/11'])
    expect(v.total).toMatchObject({ balance: 110_000, headline: '大概 2026/11 還完', note: '還剩 110,000・約 8 個月' })
    expect(v.total.forecast.map((p) => p.amount)).toEqual([90_000, 70_000, 50_000, 40_000, 30_000, 20_000, 10_000, 0])
  })

  it('leaves out assets and other kinds of debt, and is null without any loan', () => {
    const others = [account(3, '分期', { category: '分期' }), account(4, '現金', { side: 'asset', category: '貸款' })]
    expect(build([A, ...others], { 1: [30_000, 20_000, 10_000], 3: [9, 9, 9], 4: [7, 7, 7] }).total.balance).toBe(10_000)
    expect(buildPayoffView(input(others, { 3: [9], 4: [7] }))).toBeNull()
    expect(buildPayoffView({ accounts: [A], closedMonths: [], recurring: [] })).toBeNull()
  })

  it('uses the payment in force at the last closed month', () => {
    const row = (amount: number, startMonth: string, endMonth: string | null) => ({ accountId: 1, amount, startMonth, endMonth })
    const v = build([A], { 1: [50_000, 40_000, 30_000] }, [row(9000, '2025-01-01', '2025-12-01'), row(10_000, '2026-01-01', null), row(5000, '2026-06-01', null)])
    expect(v.loans[0].how).toBe('照每月還 10,000 估')
  })

  it('says how long to wait when there is one month only', () => {
    const v = build([A, B], { 1: [50_000], 2: [80_000] })
    expect(v.total).toMatchObject({ headline: '資料還不夠', note: '還剩 130,000・再結 2 個月就能估', forecast: [], how: null })
    expect(v.loans.map((l) => l.when)).toEqual(['再結 2 個月', '再結 2 個月'])
  })

  it('gives no total month while one loan has none, but says what holds it up', () => {
    const tooNew = build([A, B], { 1: [50_000, 40_000, 30_000], 2: [null, null, 80_000] })
    expect(tooNew.total).toMatchObject({ headline: '還估不出來', note: '乙再結 2 個月就能估；其他的大概 2026/06 還完', forecast: [] })
    const flat = build([A, B], { 1: [50_000, 40_000, 30_000], 2: [80_000, 80_000, 80_000] })
    expect(flat.total.note).toBe('乙的餘額最近沒有在減少；其他的大概 2026/06 還完')
    expect(flat.loans[1]).toMatchObject({ headline: '還估不出來', when: '沒有減少' })
  })

  it('starts the total where the loans still owed began, counting ones paid off since', () => {
    const v = build([account(3, '舊的'), A, account(4, '借新還舊')], { 3: [9000, 0], 1: [null, 50_000, 40_000, 30_000], 4: [null, 70_000, 60_000, null] })
    expect(v.loans.map((l) => l.name)).toEqual(['甲'])
    expect(v.total.history.map((p) => p.amount)).toEqual([120_000, 100_000, 30_000])
  })

  it('shows when everything was paid off, whether the rows went to 0 or left the month', () => {
    const zero = build([A, B], { 1: [20_000, 10_000, 0, 0], 2: [5000, 0, 0, 0] })
    expect(zero).toMatchObject({ total: { headline: '貸款都還清了', note: '2026/03 還完', forecast: [] }, loans: [] })
    expect(zero.total.history.map((p) => p.amount)).toEqual([25_000, 10_000, 0])
    expect(build([A, account(9, '卡', { category: '其他' })], { 1: [20_000, 10_000, null], 9: [1, 1, 1] }).total.note).toBe('2026/03 還完')
  })
})

describe('durationLabel', () => {
  it('writes years and months', () => {
    expect([70, 24, 8, 1].map(durationLabel)).toEqual(['約 5 年 10 個月', '約 2 年', '約 8 個月', '約 1 個月'])
  })
})

describe('layoutPayoffChart', () => {
  const SIZE = { width: 356, height: 180 }
  const { total } = build([A], { 1: [50_000, 40_000, 30_000] })

  it('runs the estimate from the last recorded month down to a baseline of 0', () => {
    const l = layoutPayoffChart(total.history, total.forecast, SIZE)
    expect(l.yTicks[0]).toMatchObject({ value: 0, y: l.plot.bottom })
    expect(l.end?.y).toBe(l.plot.bottom)
    expect(l.past.endsWith(`L${l.now.x} ${l.now.y}`)).toBe(true)
    expect(l.future.startsWith(`M${l.now.x} ${l.now.y}`)).toBe(true)
    expect(l.xMarks).toHaveLength(3)
    expect(l.xLabels.at(-1)?.text).toBe('2026/06')
  })

  it('draws no estimated line without an estimate, and one dot for one month', () => {
    expect(layoutPayoffChart(total.history, [], SIZE)).toMatchObject({ future: '', end: null })
    const one = layoutPayoffChart([{ month: '2026-01-01', amount: 5000 }], [], SIZE)
    expect(one).toMatchObject({ past: '', pastArea: '', future: '' })
    expect(one.now.x).toBeGreaterThan(one.plot.left)
  })
})
