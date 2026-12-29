import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { ledgerChargeMails, ledgerCharges, ledgerMerchantCategories, mailSync } from '@/db/schema'
import { loadCharges } from '@/lib/ledger/charges'
import { freshTestDb } from '../db/setup'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const charge = (authorizedOn: string, position: number) => ({ source: 'cathay' as const, messageId: 'm', position, cardLast4: '4321', authorizedOn, authorizedTime: '12:00', amount: 100 })

describe('loadCharges', () => {
  it('什麼都沒有：沒連上、沒有月份可翻', async () => {
    expect(await loadCharges(ctx.db, '2026-12-01')).toEqual({
      rows: [],
      mail: { connected: false, lastStatus: null, unreadable: 0 },
      firstMonth: null,
      lastMonth: null,
      rules: { byMerchant: new Map(), bankCategories: [] },
    })
  })

  it('只拿那個月的，月初月底都算；並回報最早和最晚有紀錄的月份', async () => {
    await ctx.db.insert(ledgerCharges).values([charge('2026-10-31', 0), charge('2026-11-01', 1), charge('2026-11-30', 2), charge('2026-12-01', 3)])
    const data = await loadCharges(ctx.db, '2026-11-01')
    expect(data.rows.map((r) => r.authorizedOn).sort()).toEqual(['2026-11-01', '2026-11-30'])
    expect([data.firstMonth, data.lastMonth]).toEqual(['2026-10-01', '2026-12-01'])
  })

  it('連線狀態和讀不懂的信：月底的消費隔月初才收到信，也算這個月的', async () => {
    await ctx.db.insert(mailSync).values({ id: 1, refreshToken: 'v1.x.x.x', connectedAt: new Date(), lastStatus: 'auth' })
    const mail = (messageId: string, receivedAt: string, error: string | null) => ({ messageId, source: 'cathay' as const, receivedAt: new Date(receivedAt), error })
    await ctx.db.insert(ledgerChargeMails).values([
      mail('a', '2026-11-15T07:00:00Z', '第 1 筆的金額看不懂'),
      mail('b', '2026-12-02T07:00:00Z', '第 2 筆的金額看不懂'),
      mail('c', '2026-11-16T07:00:00Z', null),
      mail('d', '2026-12-20T07:00:00Z', '第 1 筆的金額看不懂'),
    ])
    expect((await loadCharges(ctx.db, '2026-11-01')).mail).toEqual({ connected: true, lastStatus: 'auth', unreadable: 2 })
  })

  it('店的類別規則，和銀行用過的每一個類別（不分月份，沒有類別的不算）', async () => {
    await ctx.db.insert(ledgerCharges).values([
      { ...charge('2026-10-01', 0), category: '餐飲' },
      { ...charge('2026-12-01', 1), category: '餐飲' },
      { ...charge('2026-11-01', 2), category: '家電' },
      charge('2026-11-02', 3),
    ])
    await ctx.db.insert(ledgerMerchantCategories).values({ merchantKey: 'momo', category: '日用品' })
    const { rules } = await loadCharges(ctx.db, '2026-11-01')
    expect(Object.fromEntries(rules.byMerchant)).toEqual({ momo: '日用品' })
    expect([...rules.bankCategories].sort()).toEqual(['家電', '餐飲'].sort())
  })
})
