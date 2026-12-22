import { afterAll, beforeEach, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots } from '@/db/schema'
import { loadPayoffView } from '@/lib/ledger/trend'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

it('estimates from closed months and the recorded payment, and leaves an open month out', async () => {
  const { db } = ctx
  const [loan] = await db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '甲信貸' }).returning()
  const closedAt = new Date('2026-10-28T10:00:00Z')
  const months = await db
    .insert(ledgerSnapshots)
    .values([
      { month: '2026-08-01', closedAt },
      { month: '2026-09-01', closedAt },
      { month: '2026-10-01', closedAt },
      { month: '2026-11-01', closedAt: null },
    ])
    .returning()
  const amounts = [50_000, 40_000, 30_000, 30_000]
  await db.insert(ledgerBalances).values(months.map((m, i) => ({ snapshotId: m.id, accountId: loan.id, amount: amounts[i] })))
  await db.insert(ledgerRecurring).values({ name: '甲信貸', category: '貸款還款', amount: 10_000, accountId: loan.id, startMonth: '2026-08-01' })

  const view = await loadPayoffView(db)
  expect(view?.total).toMatchObject({ balance: 30_000, headline: '大概 2027/01 還完' })
  expect(view?.loans[0]).toMatchObject({ name: '甲信貸', how: '照每月還 10,000 估' })
  expect(view?.loans[0].history).toHaveLength(3)
})
