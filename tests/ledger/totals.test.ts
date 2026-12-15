import { describe, expect, it } from 'vitest'
import {
  deltaFrom,
  previousSnapshot,
  recurringTotal,
  summarizeMonth,
  trend,
  type TotalsAccount,
} from '@/lib/ledger/totals'

const accounts: TotalsAccount[] = [
  { id: 1, side: 'asset', category: '現金' },
  { id: 2, side: 'asset', category: '現金' },
  { id: 3, side: 'asset', category: '投資' },
  { id: 4, side: 'liability', category: '貸款' },
]

describe('summarizeMonth', () => {
  it('sums sides, nets them and subtotals each category', () => {
    const s = summarizeMonth(
      [
        { accountId: 1, amount: 100 },
        { accountId: 2, amount: 50 },
        { accountId: 3, amount: 400 },
        { accountId: 4, amount: 200 },
      ],
      accounts,
    )
    expect(s).toMatchObject({ assets: 550, liabilities: 200, net: 350 })
    expect(s.byCategory).toEqual([
      { side: 'asset', category: '投資', total: 400 },
      { side: 'asset', category: '現金', total: 150 },
      { side: 'liability', category: '貸款', total: 200 },
    ])
  })

  it('allows a negative net without special treatment', () => {
    const s = summarizeMonth([{ accountId: 1, amount: 100 }, { accountId: 4, amount: 700 }], accounts)
    expect(s.net).toBe(-600)
  })

  it('still counts a balance of an account that was archived later', () => {
    const archived = accounts.map((a) => (a.id === 2 ? { ...a, archivedAt: new Date() } : a))
    expect(summarizeMonth([{ accountId: 2, amount: 70 }], archived).assets).toBe(70)
  })

  it('returns zeros for a month with no rows', () => {
    expect(summarizeMonth([], accounts)).toEqual({ assets: 0, liabilities: 0, net: 0, byCategory: [] })
  })

  it('throws on a balance whose account is unknown', () => {
    expect(() => summarizeMonth([{ accountId: 99, amount: 1 }], accounts)).toThrow(/99/)
  })
})

describe('previousSnapshot and deltaFrom', () => {
  const snaps = [{ month: '2026-03-01' }, { month: '2026-10-01' }, { month: '2026-05-01' }]

  it('picks the nearest earlier snapshot, skipping unrecorded months', () => {
    expect(previousSnapshot(snaps, '2026-10-01')).toEqual({ month: '2026-05-01' })
    expect(previousSnapshot(snaps, '2026-12-01')).toEqual({ month: '2026-10-01' })
  })

  it('has no previous snapshot for the first month', () => {
    expect(previousSnapshot(snaps, '2026-03-01')).toBeUndefined()
    expect(deltaFrom({ assets: 1, liabilities: 0, net: 1 }, undefined)).toBeNull()
  })

  it('computes the change in all three totals', () => {
    expect(deltaFrom({ assets: 900, liabilities: 500, net: 400 }, { assets: 1000, liabilities: 300, net: 700 })).toEqual({
      assets: -100,
      liabilities: 200,
      net: -300,
    })
  })
})

describe('trend', () => {
  it('orders snapshots by month with one point each', () => {
    const t = trend(
      [
        { month: '2026-05-01', balances: [{ accountId: 1, amount: 10 }] },
        { month: '2026-03-01', balances: [{ accountId: 1, amount: 5 }, { accountId: 4, amount: 2 }] },
      ],
      accounts,
    )
    expect(t).toEqual([
      { month: '2026-03-01', assets: 5, liabilities: 2, net: 3 },
      { month: '2026-05-01', assets: 10, liabilities: 0, net: 10 },
    ])
  })
})

describe('recurringTotal', () => {
  const rows = [
    { amount: 100, startMonth: '2026-01-01', endMonth: null },
    { amount: 20, startMonth: '2026-01-01', endMonth: '2026-03-01' },
    { amount: 5, startMonth: '2026-04-01', endMonth: null },
  ]
  it('includes rows that started and have not ended, bounds inclusive', () => {
    expect(recurringTotal(rows, '2026-01-01')).toBe(120)
    expect(recurringTotal(rows, '2026-03-01')).toBe(120)
    expect(recurringTotal(rows, '2026-04-01')).toBe(105)
    expect(recurringTotal(rows, '2025-12-01')).toBe(0)
  })
})
