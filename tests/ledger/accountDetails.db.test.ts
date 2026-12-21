import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots } from '@/db/schema'
import { loadMonthView, saveAccountDetails } from '@/lib/ledger/month'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const SEEN = new Date('2026-10-20T04:00:00Z')
const EMPTY = { lookupUrl: null, originalAmount: null, termMonths: null, firstPaymentMonth: null }
const file = path.resolve(__dirname, '../../drizzle/0009_ledger_account_lookup_url_original_amount.sql')
// Everything after the marker comment is the backfill; run it the way drizzle does, one statement at a time.
const backfill = readFileSync(file, 'utf8')
  .split('-- backfill:')[1]
  .replace(/^[^\n]*\n/, '')
  .split('--> statement-breakpoint')
  .map((s) => s.trim())
  .filter(Boolean)

async function runBackfill() {
  for (const stmt of backfill) await ctx.db.execute(sql.raw(stmt))
}

describe('0009 backfill', () => {
  it('is safe on empty tables', async () => {
    await runBackfill()
    expect(await ctx.db.select().from(ledgerAccounts)).toEqual([])
  })

  it('fills amounts and links from names, notes and pay_from, and leaves the rest alone', async () => {
    const acc = await ctx.db
      .insert(ledgerAccounts)
      .values([
        { side: 'liability', category: '貸款', name: '台新信貸 原貸 1,200,000' },
        { side: 'liability', category: '貸款', name: '國泰信貸A' },
        { side: 'liability', category: '貸款', name: '台新信貸B' },
        { side: 'liability', category: '貸款', name: '國泰信貸C' },
        { side: 'liability', category: '貸款', name: '台新信貸D' },
        { side: 'liability', category: '貸款', name: '無資料' },
        { side: 'asset', category: '現金', name: '國泰信貸資產', note: null },
      ])
      .returning()
    const id = Object.fromEntries(acc.map((a) => [a.name, a.id]))
    const snaps = await ctx.db
      .insert(ledgerSnapshots)
      .values([
        { month: '2026-09-01', closedAt: SEEN },
        { month: '2026-10-01', closedAt: SEEN },
      ])
      .returning()
    await ctx.db.insert(ledgerBalances).values([
      { snapshotId: snaps[0].id, accountId: id['國泰信貸A'], amount: 1, note: '原 800000 舊' },
      { snapshotId: snaps[1].id, accountId: id['國泰信貸A'], amount: 1, note: '7.12% 原 950000 每月14號 14394' },
      { snapshotId: snaps[1].id, accountId: id['台新信貸B'], amount: 1, note: '看 https://bank.example/b?x=1 查' },
      { snapshotId: snaps[1].id, accountId: id['無資料'], amount: 1, note: '沒有數字' },
    ])
    await ctx.db.insert(ledgerRecurring).values({
      name: '台新還款',
      category: '貸款',
      amount: 1,
      payFrom: '[https://tsb.example/loan](https://tsb.example/loan)',
      accountId: id['台新信貸 原貸 1,200,000'],
      startMonth: '2026-01-01',
    })

    await runBackfill()
    const first = await ctx.db.select().from(ledgerAccounts).orderBy(ledgerAccounts.id)
    await runBackfill()
    expect(await ctx.db.select().from(ledgerAccounts).orderBy(ledgerAccounts.id)).toEqual(first)

    const by = Object.fromEntries(first.map((a) => [a.name, a]))
    expect(by['台新信貸 原貸 1,200,000']).toMatchObject({ originalAmount: 1200000, lookupUrl: 'https://tsb.example/loan' })
    expect(by['國泰信貸A']).toMatchObject({ originalAmount: 950000, lookupUrl: 'https://www.cathaybk.com.tw/MyBank/Quicklinks/Home' })
    expect(by['台新信貸B']).toMatchObject({ originalAmount: null, lookupUrl: 'https://bank.example/b?x=1' })
    expect(by['國泰信貸C']).toMatchObject({ originalAmount: null, lookupUrl: 'https://www.cathaybk.com.tw/MyBank/Quicklinks/Home' })
    expect(by['台新信貸D']).toMatchObject({ originalAmount: null, lookupUrl: 'https://my.taishinbank.com.tw/TIBNetBank/' })
    expect(by['無資料']).toMatchObject({ originalAmount: null, lookupUrl: null })
    expect(by['國泰信貸資產']).toMatchObject({ originalAmount: null, lookupUrl: null })
  })

  it('does not overwrite values already set', async () => {
    await ctx.db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '國泰信貸X 原貸 5', lookupUrl: 'https://mine.example', originalAmount: 7 })
    await runBackfill()
    const [a] = await ctx.db.select().from(ledgerAccounts)
    expect(a).toMatchObject({ lookupUrl: 'https://mine.example', originalAmount: 7 })
  })
})

describe('saveAccountDetails', () => {
  it('writes, returns the previous values, and shows up in the month view', async () => {
    const [a] = await ctx.db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '甲信貸' }).returning()
    const [s] = await ctx.db.insert(ledgerSnapshots).values({ month: '2026-12-01' }).returning()
    await ctx.db.insert(ledgerBalances).values({ snapshotId: s.id, accountId: a.id, amount: 10, confirmedAt: SEEN })

    const next = { lookupUrl: 'https://example.com/x', originalAmount: 600000, termMonths: 84, firstPaymentMonth: '2024-03-01' }
    const prev = await saveAccountDetails(ctx.db, a.id, next)
    expect(prev).toEqual(EMPTY)
    const view = await loadMonthView(ctx.db, '2026-12-01')
    const row = view.groups.flatMap((g) => g.rows)[0]
    expect(row).toMatchObject({ ...next, state: 'confirmed' })

    expect(await saveAccountDetails(ctx.db, a.id, prev)).toEqual(next)
    expect(await saveAccountDetails(ctx.db, a.id, EMPTY)).toEqual(EMPTY)
  })

  it('refuses a bad link, amount, term or first month, and an unknown account', async () => {
    const [a] = await ctx.db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '甲信貸' }).returning()
    await expect(saveAccountDetails(ctx.db, a.id, { ...EMPTY, lookupUrl: 'javascript:alert(1)' })).rejects.toThrow()
    await expect(saveAccountDetails(ctx.db, a.id, { ...EMPTY, originalAmount: -1 })).rejects.toThrow()
    await expect(saveAccountDetails(ctx.db, a.id, { ...EMPTY, termMonths: 0 })).rejects.toThrow()
    await expect(saveAccountDetails(ctx.db, a.id, { ...EMPTY, firstPaymentMonth: '2024-03-15' })).rejects.toThrow()
    await expect(saveAccountDetails(ctx.db, 9999, EMPTY)).rejects.toThrow()
  })

  it('keeps the term and first month checks in the database too', async () => {
    await expect(ctx.db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '乙', termMonths: 601 })).rejects.toThrow()
    await expect(ctx.db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '丙', firstPaymentMonth: '2024-03-02' })).rejects.toThrow()
  })
})
