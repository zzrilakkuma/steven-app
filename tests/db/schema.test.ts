import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { assertTestDatabaseUrl, freshTestDb } from './setup'
import {
  crawlRuns,
  ledgerAccounts,
  ledgerBalances,
  ledgerRecurring,
  ledgerSnapshots,
  listingMarks,
  listings,
  places,
  settings,
} from '@/db/schema'

let ctx: Awaited<ReturnType<typeof freshTestDb>>

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

describe('schema', () => {
  it('round-trips place + listing + mark', async () => {
    const { db } = ctx
    const [p] = await db.insert(places).values({ fingerprint: 'fp1', lat: 25.03, lng: 121.56 }).returning()
    const [l] = await db
      .insert(listings)
      .values({ sourceId: '123', placeId: p.id, price: 20000, tags: ['a'], photoUrls: ['u'], matched: true })
      .returning()
    await db.insert(listingMarks).values({ placeId: p.id, status: 'favorite', stars: 5 })
    const [m] = await db.select().from(listingMarks).where(eq(listingMarks.placeId, p.id))
    expect(l.outOfCriteria).toBe(false)
    expect(l.isRepost).toBe(false)
    expect(m.status).toBe('favorite')
    expect(m.stars).toBe(5)
    await expect(db.insert(listings).values({ sourceId: '123', placeId: p.id, matched: false })).rejects.toThrow()
  })

  it('rejects stars = 6', async () => {
    const { db } = ctx
    const [p] = await db.insert(places).values({ fingerprint: 'fp2' }).returning()
    await expect(db.insert(listingMarks).values({ placeId: p.id, stars: 6 })).rejects.toThrow()
  })

  it('rejects invalid listing_marks.status', async () => {
    const { db } = ctx
    const [p] = await db.insert(places).values({ fingerprint: 'fp3' }).returning()
    await expect(db.insert(listingMarks).values({ placeId: p.id, status: 'bogus' })).rejects.toThrow()
  })

  it('rejects invalid crawl_runs.status', async () => {
    const { db } = ctx
    await expect(db.insert(crawlRuns).values({ status: 'bogus' })).rejects.toThrow()
    await db.insert(crawlRuns).values({ status: 'ok' })
  })

  it('settings only allows id=1', async () => {
    const { db } = ctx
    const rows = await db.select().from(settings)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 1, searchPaused: false, quietStart: 23, quietEnd: 8 })
    await expect(db.insert(settings).values({ id: 2 })).rejects.toThrow()
  })
})

describe('assertTestDatabaseUrl', () => {
  it('accepts a test database', () => {
    expect(assertTestDatabaseUrl('postgres://localhost/steven_app_test', 'postgres://h/prod')).toBe(
      'postgres://localhost/steven_app_test',
    )
  })
  it('rejects unset, same-as-prod, and non-test names', () => {
    expect(() => assertTestDatabaseUrl(undefined)).toThrow()
    expect(() => assertTestDatabaseUrl('postgres://h/x_test', 'postgres://h/x_test')).toThrow()
    expect(() => assertTestDatabaseUrl('postgres://h/steven_app')).toThrow(/test/)
    expect(() => assertTestDatabaseUrl('not a url')).toThrow()
  })
})

describe('ledger schema', () => {
  it('round-trips snapshot, account, balance and recurring rows', async () => {
    const { db } = ctx
    const [s] = await db.insert(ledgerSnapshots).values({ month: '2026-10-01' }).returning()
    const [a] = await db.insert(ledgerAccounts).values({ side: 'asset', category: '現金', name: '測試戶' }).returning()
    await db.insert(ledgerBalances).values({ snapshotId: s.id, accountId: a.id, amount: 1000 })
    await db.insert(ledgerRecurring).values({
      name: '訂閱',
      category: '訂閱',
      amount: 100,
      accountId: a.id,
      startMonth: '2026-01-01',
    })
    const [b] = await db.select().from(ledgerBalances)
    const [r] = await db.select().from(ledgerRecurring)
    expect(a.sortOrder).toBe(0)
    expect(a.archivedAt).toBeNull()
    expect(b.confirmedAt).toBeNull()
    expect(r.endMonth).toBeNull()
    expect(s.month).toBe('2026-10-01')
  })

  it('keeps one snapshot per month', async () => {
    const { db } = ctx
    await db.insert(ledgerSnapshots).values({ month: '2026-10-01' })
    await expect(db.insert(ledgerSnapshots).values({ month: '2026-10-01' })).rejects.toThrow()
  })

  it('keeps one account per side and name, but allows the same name on both sides', async () => {
    const { db } = ctx
    await db.insert(ledgerAccounts).values({ side: 'asset', category: '現金', name: '同名' })
    await expect(db.insert(ledgerAccounts).values({ side: 'asset', category: '投資', name: '同名' })).rejects.toThrow()
    await db.insert(ledgerAccounts).values({ side: 'liability', category: '貸款', name: '同名' })
  })

  it('rejects an invalid side', async () => {
    const { db } = ctx
    await expect(db.insert(ledgerAccounts).values({ side: 'bogus' as 'asset', category: '現金', name: 'x' })).rejects.toThrow()
  })

  it('rejects a negative balance and a duplicate balance row', async () => {
    const { db } = ctx
    const [s] = await db.insert(ledgerSnapshots).values({ month: '2026-10-01' }).returning()
    const [a] = await db.insert(ledgerAccounts).values({ side: 'asset', category: '現金', name: 'x' }).returning()
    await expect(db.insert(ledgerBalances).values({ snapshotId: s.id, accountId: a.id, amount: -1 })).rejects.toThrow()
    await db.insert(ledgerBalances).values({ snapshotId: s.id, accountId: a.id, amount: 0 })
    await expect(db.insert(ledgerBalances).values({ snapshotId: s.id, accountId: a.id, amount: 5 })).rejects.toThrow()
  })

  it('rejects a negative recurring amount', async () => {
    const { db } = ctx
    await expect(
      db.insert(ledgerRecurring).values({ name: 'x', category: '訂閱', amount: -1, startMonth: '2026-01-01' }),
    ).rejects.toThrow()
  })
})
