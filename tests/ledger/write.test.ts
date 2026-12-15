import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots } from '@/db/schema'
import { parseRecords } from '@/lib/ledger/csv'
import { buildImportPlan, type AssetCsvRow, type LiabilityCsvRow } from '@/lib/ledger/import'
import { summarizeMonth } from '@/lib/ledger/totals'
import { writePlan } from '@/lib/ledger/write'

const dir = path.resolve(__dirname, '../fixtures/ledger')
const plan = buildImportPlan(
  parseRecords(readFileSync(path.join(dir, 'assets.csv'), 'utf8')) as AssetCsvRow[],
  parseRecords(readFileSync(path.join(dir, 'liabilities.csv'), 'utf8')) as LiabilityCsvRow[],
)

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const counts = async () => ({
  accounts: (await ctx.db.select().from(ledgerAccounts)).length,
  snapshots: (await ctx.db.select().from(ledgerSnapshots)).length,
  balances: (await ctx.db.select().from(ledgerBalances)).length,
  recurring: (await ctx.db.select().from(ledgerRecurring)).length,
})

describe('writePlan', () => {
  it('writes the planned rows and the stored totals equal the planned totals', async () => {
    await writePlan(ctx.db, plan)
    expect(await counts()).toEqual({
      accounts: plan.accounts.length,
      snapshots: plan.snapshots.length,
      balances: plan.balances.length,
      recurring: plan.recurring.length,
    })
    const accounts = await ctx.db.select().from(ledgerAccounts)
    for (const m of plan.report.months) {
      const [snap] = await ctx.db.select().from(ledgerSnapshots).where(eq(ledgerSnapshots.month, m.month))
      const rows = await ctx.db.select().from(ledgerBalances).where(eq(ledgerBalances.snapshotId, snap.id))
      expect(summarizeMonth(rows, accounts)).toMatchObject({ assets: m.assets, liabilities: m.liabilities })
      expect(rows.every((r) => r.confirmedAt !== null)).toBe(true)
    }
  })

  it('links a loan payment to its liability account and archives accounts missing from the last month', async () => {
    await writePlan(ctx.db, plan)
    const [loan] = await ctx.db.select().from(ledgerAccounts).where(eq(ledgerAccounts.name, '甲信貸'))
    const [pay] = await ctx.db.select().from(ledgerRecurring).where(eq(ledgerRecurring.name, '甲信貸'))
    expect(pay.accountId).toBe(loan.id)
    expect(loan.archivedAt).not.toBeNull()
    const [wallet] = await ctx.db.select().from(ledgerAccounts).where(eq(ledgerAccounts.name, '錢包'))
    expect(wallet.archivedAt).toBeNull()
  })

  it('is safe to run twice: same rows, no duplicates, no new timestamps on confirmed balances', async () => {
    await writePlan(ctx.db, plan)
    const first = await ctx.db.select().from(ledgerBalances)
    await writePlan(ctx.db, plan)
    expect(await counts()).toEqual({
      accounts: plan.accounts.length,
      snapshots: plan.snapshots.length,
      balances: plan.balances.length,
      recurring: plan.recurring.length,
    })
    const second = await ctx.db.select().from(ledgerBalances)
    expect(second.map((b) => b.confirmedAt?.getTime()).sort()).toEqual(first.map((b) => b.confirmedAt?.getTime()).sort())
  })

  it('restores a corrected amount on re-run', async () => {
    await writePlan(ctx.db, plan)
    await ctx.db.update(ledgerBalances).set({ amount: 1 })
    await writePlan(ctx.db, plan)
    const amounts = (await ctx.db.select().from(ledgerBalances)).map((b) => b.amount)
    expect(amounts.filter((a) => a === 1).length).toBeLessThan(amounts.length)
  })

  it('writes nothing when a later row fails', async () => {
    const bad = { ...plan, recurring: [...plan.recurring, { ...plan.recurring[0], amount: -1, startMonth: '2030-01-01' }] }
    await expect(writePlan(ctx.db, bad)).rejects.toThrow()
    expect(await counts()).toEqual({ accounts: 0, snapshots: 0, balances: 0, recurring: 0 })
  })
})
