import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots } from '@/db/schema'
import {
  addRecurring,
  changeAmount,
  changePayFrom,
  loadRecurringRows,
  restoreAddedRecurring,
  restoreAmount,
  restoreEndMonth,
  restorePayFrom,
  setEndMonth,
} from '@/lib/ledger/recurring'
import { buildRecurringView } from '@/lib/ledger/recurringView'
import { loadTrendView } from '@/lib/ledger/trend'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const M = '2026-12-01'
const NOV = '2026-11-01'
const all = async () => (await ctx.db.select().from(ledgerRecurring)).sort((a, b) => a.id - b.id)
const strip = (rows: Awaited<ReturnType<typeof all>>) => rows.map((r) => ({ ...r, id: 0 }))

async function seed() {
  const [loan] = await ctx.db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '甲信貸' }).returning()
  const [old, fresh, ended, linked] = await ctx.db
    .insert(ledgerRecurring)
    .values([
      { name: '影音', category: '訂閱', amount: 100, payFrom: '銀行甲', startMonth: '2026-01-01' },
      { name: '新訂閱', category: '訂閱', amount: 50, payFrom: '銀行甲', startMonth: M },
      { name: '舊保險', category: '保險', amount: 700, startMonth: '2025-01-01', endMonth: '2026-06-01' },
      { name: '甲信貸', category: '貸款還款', amount: 5000, payFrom: '銀行乙', accountId: loan.id, startMonth: '2026-01-01', endMonth: '2027-03-01' },
    ])
    .returning()
  return { old, fresh, ended, linked }
}

describe('changeAmount', () => {
  it('ends the old row the month before and starts a new one this month, and the undo puts it back', async () => {
    const { old } = await seed()
    const before = strip(await all())
    const undo = await changeAmount(ctx.db, M, old.id, 120)
    const rows = await all()
    expect(rows.find((r) => r.id === old.id)).toMatchObject({ amount: 100, endMonth: NOV })
    expect(rows.find((r) => r.name === '影音' && r.startMonth === M)).toMatchObject({ amount: 120, endMonth: null, payFrom: '銀行甲', category: '訂閱' })
    expect(buildRecurringView(await loadRecurringRows(ctx.db), M).groups[0].rows.find((r) => r.name === '影音')).toMatchObject({ amount: 120, previousAmount: 100 })

    await restoreAmount(ctx.db, old.id, undo)
    expect(strip(await all())).toEqual(before)
  })

  it('changes a row that started this month in place', async () => {
    const { fresh } = await seed()
    const undo = await changeAmount(ctx.db, M, fresh.id, 60)
    expect(undo).toEqual({ kind: 'inPlace', amount: 50 })
    const rows = await all()
    expect(rows).toHaveLength(4)
    expect(rows.find((r) => r.id === fresh.id)?.amount).toBe(60)
    await restoreAmount(ctx.db, fresh.id, undo)
    expect((await all()).find((r) => r.id === fresh.id)?.amount).toBe(50)
  })

  it('keeps a row that is already set to end, and its loan link, on the new row', async () => {
    const { linked } = await seed()
    const before = strip(await all())
    const undo = await changeAmount(ctx.db, M, linked.id, 5200)
    const created = (await all()).find((r) => r.name === '甲信貸' && r.startMonth === M)!
    expect(created).toMatchObject({ amount: 5200, accountId: linked.accountId, endMonth: '2027-03-01', payFrom: '銀行乙' })
    await restoreAmount(ctx.db, linked.id, undo)
    expect(strip(await all())).toEqual(before)
  })

  it('changes nothing when this month already has a row of that name', async () => {
    const { old } = await seed()
    await ctx.db.insert(ledgerRecurring).values({ name: '影音', category: '學習', amount: 1, startMonth: M, endMonth: M })
    const before = strip(await all())
    await expect(changeAmount(ctx.db, M, old.id, 120)).rejects.toThrow()
    expect(strip(await all())).toEqual(before)
  })

  it('refuses a row that has ended and a bad amount', async () => {
    const { ended, old } = await seed()
    await expect(changeAmount(ctx.db, M, ended.id, 1)).rejects.toThrow()
    await expect(changeAmount(ctx.db, M, old.id, -1)).rejects.toThrow()
    await expect(changeAmount(ctx.db, M, old.id, 1.5)).rejects.toThrow()
  })
})

describe('changePayFrom', () => {
  it('changes the account on the row and restores it', async () => {
    const { old } = await seed()
    const prev = await changePayFrom(ctx.db, old.id, ' 銀行乙 ')
    expect(prev).toBe('銀行甲')
    expect((await all()).find((r) => r.id === old.id)?.payFrom).toBe('銀行乙')
    await restorePayFrom(ctx.db, old.id, prev)
    expect((await all()).find((r) => r.id === old.id)?.payFrom).toBe('銀行甲')
  })

  it('clears the account when it is left blank', async () => {
    const { old } = await seed()
    await changePayFrom(ctx.db, old.id, '  ')
    expect((await all()).find((r) => r.id === old.id)?.payFrom).toBeNull()
  })
})

describe('setEndMonth (不付了)', () => {
  it('writes this month as the end month: the row still counts this month, and undo clears it', async () => {
    const { old } = await seed()
    const prev = await setEndMonth(ctx.db, M, old.id, M)
    expect(prev).toBeNull()
    const view = buildRecurringView(await loadRecurringRows(ctx.db), M)
    expect(view.groups[0].rows.find((r) => r.name === '影音')?.endsThisMonth).toBe(true)
    expect(buildRecurringView(await loadRecurringRows(ctx.db), '2027-01-01').ended.map((r) => r.name)).toContain('影音')
    await restoreEndMonth(ctx.db, old.id, prev)
    expect((await all()).find((r) => r.id === old.id)?.endMonth).toBeNull()
  })

  it('can take the stop back (還是要付), restoring the old end month on undo', async () => {
    const { linked } = await seed()
    const prev = await setEndMonth(ctx.db, M, linked.id, null)
    expect(prev).toBe('2027-03-01')
    expect((await all()).find((r) => r.id === linked.id)?.endMonth).toBeNull()
    await restoreEndMonth(ctx.db, linked.id, prev)
    expect((await all()).find((r) => r.id === linked.id)?.endMonth).toBe('2027-03-01')
  })

  it('refuses an end month that is not this month, and a row that has ended', async () => {
    const { old, ended } = await seed()
    await expect(setEndMonth(ctx.db, M, old.id, NOV)).rejects.toThrow()
    await expect(setEndMonth(ctx.db, M, ended.id, M)).rejects.toThrow()
  })
})

describe('addRecurring', () => {
  it('adds a row that starts this month, and undo takes out that row only', async () => {
    await seed()
    const before = strip(await all())
    const id = await addRecurring(ctx.db, M, { category: '學習', name: ' 線上課 ', amount: 300, payFrom: '' })
    const row = (await all()).find((r) => r.id === id)!
    expect(row).toMatchObject({ name: '線上課', category: '學習', amount: 300, payFrom: null, startMonth: M, endMonth: null })
    await restoreAddedRecurring(ctx.db, M, id)
    expect(strip(await all())).toEqual(before)
  })

  it('refuses an empty name, a bad amount and a repeated name in the same month', async () => {
    await seed()
    await expect(addRecurring(ctx.db, M, { category: '學習', name: ' ', amount: 1, payFrom: null })).rejects.toThrow()
    await expect(addRecurring(ctx.db, M, { category: '學習', name: 'x', amount: -5, payFrom: null })).rejects.toThrow()
    await expect(addRecurring(ctx.db, M, { category: '訂閱', name: '新訂閱', amount: 1, payFrom: null })).rejects.toThrow()
  })
})

describe('loadRecurringRows', () => {
  it('carries the linked loan account name', async () => {
    await seed()
    const rows = await loadRecurringRows(ctx.db)
    expect(rows.find((r) => r.name === '甲信貸')?.accountName).toBe('甲信貸')
    expect(rows.find((r) => r.name === '影音')?.accountName).toBeNull()
  })
})

describe('loadTrendView', () => {
  it('is empty with no snapshots and ignores a snapshot with no balances', async () => {
    expect((await loadTrendView(ctx.db)).empty).toBe(true)
    await ctx.db.insert(ledgerSnapshots).values({ month: M })
    expect((await loadTrendView(ctx.db)).empty).toBe(true)
  })

  it('totals each recorded month, newest first in the list', async () => {
    const [cash, loan] = await ctx.db
      .insert(ledgerAccounts)
      .values([
        { side: 'asset', category: '現金', name: '錢包' },
        { side: 'liability', category: '貸款', name: '甲信貸' },
      ])
      .returning()
    const snaps = await ctx.db.insert(ledgerSnapshots).values([{ month: '2026-08-01' }, { month: '2026-11-01', closedAt: new Date('2026-11-29T17:00:00Z') }]).returning()
    await ctx.db.insert(ledgerBalances).values([
      { snapshotId: snaps[0].id, accountId: cash.id, amount: 100 },
      { snapshotId: snaps[0].id, accountId: loan.id, amount: 300 },
      { snapshotId: snaps[1].id, accountId: cash.id, amount: 500 },
    ])
    const view = await loadTrendView(ctx.db)
    expect(view.rows).toEqual([
      { month: '2026-11-01', closedOn: '2026-11-30', assets: 500, liabilities: 0, net: 500 },
      { month: '2026-08-01', closedOn: null, assets: 100, liabilities: 300, net: -200 },
    ])
    expect(view.points.map((p) => p.x)).toEqual([0, 1])
  })
})
