import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { ledgerAccounts, ledgerBalances, ledgerSnapshots } from '@/db/schema'
import {
  addAccount,
  closeMonth,
  loadMonthView,
  markUnchanged,
  removeFromMonth,
  restoreAdded,
  restoreBalance,
  restoreClosed,
  restoreRemoved,
  saveBalance,
} from '@/lib/ledger/month'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const SEEN = new Date('2026-10-20T04:00:00Z')
const NOW = new Date('2026-12-03T02:00:00Z')
const LATER = new Date('2026-12-03T03:00:00Z')
const DEC = '2026-12-01'
const OCT = '2026-10-01'

// Two months of history (September was skipped): wallet, savings, fund, a loan, and an archived account.
async function seedHistory() {
  const accounts = await ctx.db
    .insert(ledgerAccounts)
    .values([
      { side: 'asset', category: '現金', name: '錢包', sortOrder: 0 },
      { side: 'asset', category: '現金', name: '活存', sortOrder: 1 },
      { side: 'asset', category: '投資', name: '基金', sortOrder: 2 },
      { side: 'liability', category: '貸款', name: '甲信貸', sortOrder: 0 },
      { side: 'asset', category: '現金', name: '舊帳戶', sortOrder: 9, archivedAt: SEEN },
    ])
    .returning()
  const id = Object.fromEntries(accounts.map((a) => [a.name, a.id])) as Record<string, number>
  const snaps = await ctx.db
    .insert(ledgerSnapshots)
    .values([
      { month: '2026-08-01', closedAt: SEEN },
      { month: OCT, closedAt: SEEN, note: '本期信用卡 1,234' },
    ])
    .returning()
  const aug = snaps.find((s) => s.month === '2026-08-01')!
  const oct = snaps.find((s) => s.month === OCT)!
  await ctx.db.insert(ledgerBalances).values([
    { snapshotId: aug.id, accountId: id['舊帳戶'], amount: 70, confirmedAt: SEEN },
    { snapshotId: oct.id, accountId: id['錢包'], amount: 100, note: '現金放家裡', confirmedAt: SEEN },
    { snapshotId: oct.id, accountId: id['活存'], amount: 200, confirmedAt: SEEN },
    { snapshotId: oct.id, accountId: id['基金'], amount: 1000, confirmedAt: SEEN },
    { snapshotId: oct.id, accountId: id['甲信貸'], amount: 500, confirmedAt: SEEN },
    { snapshotId: oct.id, accountId: id['舊帳戶'], amount: 50, confirmedAt: SEEN },
  ])
  return id
}

const snapshot = async (month: string) => (await ctx.db.select().from(ledgerSnapshots).where(eq(ledgerSnapshots.month, month)))[0]
async function balances(month: string) {
  const s = await snapshot(month)
  if (!s) return undefined
  const rows = await ctx.db.select().from(ledgerBalances).where(eq(ledgerBalances.snapshotId, s.id))
  return rows.sort((a, b) => a.accountId - b.accountId)
}
const account = async (id: number) => (await ctx.db.select().from(ledgerAccounts).where(eq(ledgerAccounts.id, id)))[0]

describe('first write of a month', () => {
  it('creates the snapshot and copies the latest earlier snapshot, active accounts only, confirmedAt null', async () => {
    const id = await seedHistory()
    expect(await snapshot(DEC)).toBeUndefined()
    await saveBalance(ctx.db, DEC, id['錢包'], 150, null, NOW)
    const rows = (await balances(DEC))!
    expect(rows.map((r) => [r.accountId, r.amount, r.confirmedAt?.getTime() ?? null])).toEqual([
      [id['錢包'], 150, NOW.getTime()],
      [id['活存'], 200, null],
      [id['基金'], 1000, null],
      [id['甲信貸'], 500, null],
    ])
    expect(rows.find((r) => r.accountId === id['活存'])!.note).toBeNull()
    expect(rows.find((r) => r.accountId === id['錢包'])!.note).toBeNull() // the edit replaced the note
    expect((await snapshot(DEC)).closedAt).toBeNull()
  })

  it('copies the previous note on the rows it did not touch', async () => {
    const id = await seedHistory()
    await saveBalance(ctx.db, DEC, id['活存'], 210, null, NOW)
    expect((await balances(DEC))!.find((r) => r.accountId === id['錢包'])!.note).toBe('現金放家裡')
  })

  it('repeating writes never adds rows or snapshots, and the second save returns the first as prev', async () => {
    const id = await seedHistory()
    await saveBalance(ctx.db, DEC, id['錢包'], 150, null, NOW)
    const prev = await saveBalance(ctx.db, DEC, id['錢包'], 160, null, LATER)
    expect(prev).toEqual({ amount: 150, note: null, confirmedAt: NOW })
    await markUnchanged(ctx.db, DEC, id['活存'], LATER)
    expect(await ctx.db.select().from(ledgerSnapshots)).toHaveLength(3)
    expect(await balances(DEC)).toHaveLength(4)
  })

  it('copies only once: a row removed from the month stays removed after later writes', async () => {
    const id = await seedHistory()
    await removeFromMonth(ctx.db, DEC, id['基金'], NOW)
    await saveBalance(ctx.db, DEC, id['錢包'], 150, null, LATER)
    expect((await balances(DEC))!.map((r) => r.accountId)).not.toContain(id['基金'])
  })

  it('writes nothing, not even the snapshot, when the write is refused', async () => {
    const id = await seedHistory()
    await expect(saveBalance(ctx.db, DEC, id['舊帳戶'], 5, null, NOW)).rejects.toThrow() // not in this month
    await expect(saveBalance(ctx.db, DEC, id['錢包'], -1, null, NOW)).rejects.toThrow()
    await expect(saveBalance(ctx.db, DEC, id['錢包'], 1.5, null, NOW)).rejects.toThrow()
    await expect(saveBalance(ctx.db, DEC, id['錢包'], 3_000_000_000, null, NOW)).rejects.toThrow()
    await expect(saveBalance(ctx.db, DEC, id['錢包'], 1, '字'.repeat(201), NOW)).rejects.toThrow()
    expect(await snapshot(DEC)).toBeUndefined()
  })

  it('with no earlier snapshot, a close creates an empty month', async () => {
    await closeMonth(ctx.db, DEC, NOW)
    expect(await balances(DEC)).toEqual([])
  })
})

describe('saveBalance', () => {
  it('stores amount and trimmed note and stamps confirmedAt; a blank note stores null', async () => {
    const id = await seedHistory()
    await saveBalance(ctx.db, DEC, id['活存'], 0, '  清空了  ', NOW)
    const row = (await balances(DEC))!.find((r) => r.accountId === id['活存'])!
    expect(row).toMatchObject({ amount: 0, note: '清空了' })
    expect(row.confirmedAt).toEqual(NOW)
    await saveBalance(ctx.db, DEC, id['活存'], 5, '   ', LATER)
    expect((await balances(DEC))!.find((r) => r.accountId === id['活存'])!.note).toBeNull()
  })

  it('restoreBalance puts back amount, note and an empty confirmedAt', async () => {
    const id = await seedHistory()
    const prev = await saveBalance(ctx.db, DEC, id['錢包'], 150, '改了', NOW)
    expect(prev).toEqual({ amount: 100, note: '現金放家裡', confirmedAt: null })
    await restoreBalance(ctx.db, DEC, id['錢包'], prev)
    const row = (await balances(DEC))!.find((r) => r.accountId === id['錢包'])!
    expect({ amount: row.amount, note: row.note, confirmedAt: row.confirmedAt }).toEqual(prev)
  })
})

describe('markUnchanged', () => {
  it('writes only confirmedAt and returns the row as it was', async () => {
    const id = await seedHistory()
    const prev = await markUnchanged(ctx.db, DEC, id['活存'], NOW)
    expect(prev).toEqual({ amount: 200, note: null, confirmedAt: null })
    const row = (await balances(DEC))!.find((r) => r.accountId === id['活存'])!
    expect(row).toMatchObject({ amount: 200, note: null })
    expect(row.confirmedAt).toEqual(NOW)
    await restoreBalance(ctx.db, DEC, id['活存'], prev)
    expect((await balances(DEC))!.find((r) => r.accountId === id['活存'])!.confirmedAt).toBeNull()
  })
})

describe('removeFromMonth', () => {
  it('takes the row out of this month, archives the account, and restoreRemoved brings both back', async () => {
    const id = await seedHistory()
    await saveBalance(ctx.db, DEC, id['基金'], 1200, '賺了', NOW)
    const prev = await removeFromMonth(ctx.db, DEC, id['基金'], LATER)
    expect(prev).toEqual({ balance: { amount: 1200, note: '賺了', confirmedAt: NOW }, archivedAt: null })
    expect((await balances(DEC))!.map((r) => r.accountId)).not.toContain(id['基金'])
    expect((await account(id['基金'])).archivedAt).toEqual(LATER)
    // October still has it
    expect((await balances(OCT))!.map((r) => r.accountId)).toContain(id['基金'])

    await restoreRemoved(ctx.db, DEC, id['基金'], prev)
    const row = (await balances(DEC))!.find((r) => r.accountId === id['基金'])!
    expect({ amount: row.amount, note: row.note, confirmedAt: row.confirmedAt }).toEqual(prev.balance)
    expect((await account(id['基金'])).archivedAt).toBeNull()
  })

  it('does not archive an account that a later month still uses (editing a past month)', async () => {
    const id = await seedHistory()
    await saveBalance(ctx.db, DEC, id['錢包'], 150, null, NOW) // December exists and holds the wallet
    const prev = await removeFromMonth(ctx.db, OCT, id['錢包'], LATER)
    expect(prev.archivedAt).toBeNull()
    expect((await account(id['錢包'])).archivedAt).toBeNull()
    expect((await balances(OCT))!.map((r) => r.accountId)).not.toContain(id['錢包'])
  })

  it('refuses an account that is not in the month and leaves the month unstored', async () => {
    const id = await seedHistory()
    await expect(removeFromMonth(ctx.db, DEC, id['舊帳戶'], NOW)).rejects.toThrow()
    expect(await snapshot(DEC)).toBeUndefined()
  })
})

describe('addAccount', () => {
  it('creates the account in the group it was added to, sorted last, confirmed', async () => {
    const id = await seedHistory()
    const { accountId, undo } = await addAccount(ctx.db, DEC, { side: 'asset', category: '加密貨幣', name: ' 錢包乙 ', amount: 42 }, NOW)
    expect(undo).toEqual({ created: true, category: '加密貨幣', archivedAt: null })
    const a = await account(accountId)
    expect(a).toMatchObject({ side: 'asset', category: '加密貨幣', name: '錢包乙', archivedAt: null })
    expect(a.sortOrder).toBe(10)
    const row = (await balances(DEC))!.find((r) => r.accountId === accountId)!
    expect(row).toMatchObject({ amount: 42, note: null })
    expect(row.confirmedAt).toEqual(NOW)
    expect(Object.values(id)).not.toContain(accountId)
  })

  it('refuses a name that is already in the month, on the same side', async () => {
    await seedHistory()
    await expect(addAccount(ctx.db, DEC, { side: 'asset', category: '現金', name: '錢包', amount: 1 }, NOW)).rejects.toThrow()
    expect(await snapshot(DEC)).toBeUndefined()
    // the same name on the other side is a different account
    await addAccount(ctx.db, DEC, { side: 'liability', category: '借款', name: '錢包', amount: 1 }, NOW)
  })

  it('reuses an archived account of that name and unarchives it', async () => {
    const id = await seedHistory()
    const { accountId, undo } = await addAccount(ctx.db, DEC, { side: 'asset', category: '投資', name: '舊帳戶', amount: 9 }, NOW)
    expect(accountId).toBe(id['舊帳戶'])
    expect(undo).toEqual({ created: false, category: '現金', archivedAt: SEEN })
    expect(await account(accountId)).toMatchObject({ category: '投資', archivedAt: null })
  })

  it('restoreAdded removes the row; a new account is archived, a reused one gets its old flags back', async () => {
    const id = await seedHistory()
    const fresh = await addAccount(ctx.db, DEC, { side: 'asset', category: '其他', name: '新的', amount: 5 }, NOW)
    await restoreAdded(ctx.db, DEC, fresh.accountId, fresh.undo, LATER)
    expect((await balances(DEC))!.map((r) => r.accountId)).not.toContain(fresh.accountId)
    expect((await account(fresh.accountId)).archivedAt).toEqual(LATER)

    const reused = await addAccount(ctx.db, DEC, { side: 'asset', category: '投資', name: '舊帳戶', amount: 9 }, NOW)
    await restoreAdded(ctx.db, DEC, reused.accountId, reused.undo, LATER)
    expect(await account(id['舊帳戶'])).toMatchObject({ category: '現金', archivedAt: SEEN })
    expect((await balances(DEC))!.map((r) => r.accountId)).not.toContain(id['舊帳戶'])

    // and the name can be added again
    await addAccount(ctx.db, DEC, { side: 'asset', category: '其他', name: '新的', amount: 6 }, LATER)
  })

  it('validates name, category, side and amount', async () => {
    await seedHistory()
    const ok = { side: 'asset' as const, category: '現金', name: 'x', amount: 1 }
    await expect(addAccount(ctx.db, DEC, { ...ok, name: '   ' }, NOW)).rejects.toThrow()
    await expect(addAccount(ctx.db, DEC, { ...ok, name: '字'.repeat(61) }, NOW)).rejects.toThrow()
    await expect(addAccount(ctx.db, DEC, { ...ok, category: '' }, NOW)).rejects.toThrow()
    await expect(addAccount(ctx.db, DEC, { ...ok, side: 'other' as never }, NOW)).rejects.toThrow()
    await expect(addAccount(ctx.db, DEC, { ...ok, amount: -5 }, NOW)).rejects.toThrow()
    expect(await snapshot(DEC)).toBeUndefined()
  })

  it('adding to a past month does not make the account active again for the latest month', async () => {
    await seedHistory()
    await saveBalance(ctx.db, DEC, (await ctx.db.select().from(ledgerAccounts).where(eq(ledgerAccounts.name, '錢包')))[0].id, 1, null, NOW)
    const { accountId } = await addAccount(ctx.db, OCT, { side: 'asset', category: '其他', name: '十月才有', amount: 5 }, NOW)
    expect((await account(accountId)).archivedAt).toEqual(NOW)
  })
})

describe('closeMonth', () => {
  it('writes closedAt, keeps the first timestamp on a repeat, and restoreClosed reopens', async () => {
    await seedHistory()
    expect(await closeMonth(ctx.db, DEC, NOW)).toBeNull()
    expect((await snapshot(DEC)).closedAt).toEqual(NOW)
    expect(await closeMonth(ctx.db, DEC, LATER)).toEqual(NOW)
    expect((await snapshot(DEC)).closedAt).toEqual(NOW)
    await restoreClosed(ctx.db, DEC, null)
    expect((await snapshot(DEC)).closedAt).toBeNull()
  })

  it('closing does not block on carried rows: they stay as they are', async () => {
    const id = await seedHistory()
    await closeMonth(ctx.db, DEC, NOW)
    const rows = (await balances(DEC))!
    expect(rows).toHaveLength(4)
    expect(rows.every((r) => r.confirmedAt === null)).toBe(true)
    expect(rows.find((r) => r.accountId === id['基金'])!.amount).toBe(1000)
  })
})

describe('loadMonthView', () => {
  it('shows an untouched month from the previous snapshot without writing anything', async () => {
    await seedHistory()
    const v = await loadMonthView(ctx.db, DEC)
    expect(v.closed).toBe(false)
    expect(v.totals).toEqual({ assets: 1300, liabilities: 500, net: 800 })
    expect(v.groups.flatMap((g) => g.rows).every((r) => r.state === 'carried')).toBe(true)
    expect(v.previous?.month).toBe(OCT)
    expect(await snapshot(DEC)).toBeUndefined()
  })

  it('after a write, the edited row is confirmed and the rest are still carried', async () => {
    const id = await seedHistory()
    await saveBalance(ctx.db, DEC, id['錢包'], 150, null, NOW)
    const v = await loadMonthView(ctx.db, DEC)
    const rows = v.groups.flatMap((g) => g.rows)
    expect(rows.find((r) => r.accountId === id['錢包'])).toMatchObject({ amount: 150, state: 'confirmed' })
    expect(rows.filter((r) => r.state === 'carried')).toHaveLength(3)
    // October's total still counts the archived account's 50, which the 50 more on the wallet makes up for
    expect(v.delta).toEqual({ assets: 0, liabilities: 0, net: 0 })
  })

  it('shows a past closed month with its archived account and its note-free rows', async () => {
    await seedHistory()
    const v = await loadMonthView(ctx.db, OCT)
    expect(v.closed).toBe(true)
    expect(v.groups.find((g) => g.category === '現金' && g.side === 'asset')!.rows.map((r) => r.name)).toEqual(['錢包', '活存', '舊帳戶'])
    expect(v.previous?.month).toBe('2026-08-01')
  })

  it('is empty on a fresh database', async () => {
    const v = await loadMonthView(ctx.db, DEC)
    expect(v.empty).toBe(true)
    expect(v.previous).toBeNull()
  })
})
