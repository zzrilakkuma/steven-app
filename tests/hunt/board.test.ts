import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { crawlRuns, listingMarks, listings, places, priceHistory } from '@/db/schema'
import { getBoard, getCompare, getListingDetail, locateListing } from '@/lib/hunt/board'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const NOW = new Date('2026-12-15T00:00:00Z') // 08:00 Taipei
const T0759 = new Date('2026-12-14T23:59:00Z')
const T0800 = new Date('2026-12-15T00:00:00Z')
let n = 0
async function place() {
  const [p] = await ctx.db.insert(places).values({ fingerprint: `fp${++n}` }).returning()
  return p.id
}
async function listing(placeId: number | null, o: Partial<typeof listings.$inferInsert> = {}) {
  const [l] = await ctx.db
    .insert(listings)
    .values({
      sourceId: `s${++n}`, placeId, title: 't', price: 15000, sectionId: 11, matched: true,
      matchedAt: T0800, layoutText: '1房1廳', ...o,
    })
    .returning()
  return l
}
const allRows = (b: Awaited<ReturnType<typeof getBoard>>) => b.rows

describe('getBoard', () => {
  it('keeps earlier days in the same list, newest first, each row dated; only today counts as new', async () => {
    const a = await listing(await place(), { matchedAt: T0759 })
    const b = await listing(await place(), { matchedAt: T0800 })
    const today = await getBoard(ctx.db, 'all', NOW)
    expect(allRows(today).map((r) => r.listingId)).toEqual([b.id, a.id])
    expect(allRows(today).map((r) => r.foundText)).toEqual(['12/15', '12/15']) // 07:59 與 08:00 是同一個日曆日
    expect(allRows(today).map((r) => r.tags.includes('新'))).toEqual([true, false])
    expect(today.newToday).toBe(1)
  })

  it('a listing held overnight shows in today once its push went out', async () => {
    // 凌晨 02:00 符合、08:07 才整合推播：點開推播時要在「今天」，不能掉到「之前」
    const night = new Date('2026-12-14T18:00:00Z')
    const pushedAt = new Date('2026-12-15T00:07:00Z')
    const now = new Date('2026-12-15T00:10:00Z')
    const held = await listing(await place(), { matchedAt: night, notifiedAt: pushedAt })
    const today = await getBoard(ctx.db, 'all', now)
    expect(allRows(today).map((r) => r.listingId)).toEqual([held.id])
    expect(allRows(today)[0].tags).toContain('新')
    expect(today.newToday).toBe(1)
    expect(await locateListing(ctx.db, held.id, now)).toEqual({ tab: 'all', placeId: held.placeId })
  })

  it('a listing pushed on an earlier day stays in the list with its date and is not new', async () => {
    const old = await listing(await place(), { matchedAt: new Date('2026-12-13T02:00:00Z'), notifiedAt: new Date('2026-12-13T02:01:00Z') })
    const b = await getBoard(ctx.db, 'all', NOW)
    expect(allRows(b).map((r) => [r.listingId, r.foundText])).toEqual([[old.id, '12/13']])
    expect(b.newToday).toBe(0)
  })

  it('an earlier favorite stays in the list until it is delisted', async () => {
    const p = await place()
    const fav = await listing(p, { matchedAt: new Date('2026-12-13T02:00:00Z') })
    await ctx.db.insert(listingMarks).values({ placeId: p, status: 'favorite' })
    expect(allRows(await getBoard(ctx.db, 'all', NOW)).map((r) => r.listingId)).toEqual([fav.id])
    await ctx.db.update(listings).set({ delistedAt: T0759 })
    expect(allRows(await getBoard(ctx.db, 'all', NOW))).toEqual([])
    expect(allRows(await getBoard(ctx.db, 'favorites', NOW)).map((r) => r.listingId)).toEqual([fav.id])
  })

  it('shows a reposted place once with the newer data and place stars', async () => {
    const p = await place()
    await listing(p, { title: 'old', firstSeenAt: new Date('2026-12-01T00:00:00Z'), matchedAt: T0759 })
    const newer = await listing(p, { title: 'new', firstSeenAt: new Date('2026-12-10T00:00:00Z'), isRepost: true })
    await ctx.db.insert(listingMarks).values({ placeId: p, status: 'none', stars: 3 })
    const rows = allRows(await getBoard(ctx.db, 'all', NOW))
    expect(rows).toHaveLength(1)
    expect(rows[0].listingId).toBe(newer.id)
    expect(rows[0].title).toBe('new')
    expect(rows[0].stars).toBe(3)
    expect(rows[0].tags).toContain('重新刊登')
  })

  it('puts today-dismissed at the bottom and drops yesterday-dismissed', async () => {
    const p1 = await place()
    const p2 = await place()
    const p3 = await place()
    const dismissedToday = await listing(p1, { matchedAt: new Date('2026-12-15T01:00:00Z') })
    const normal = await listing(p2, { matchedAt: new Date('2026-12-15T00:30:00Z') })
    await ctx.db.insert(listingMarks).values({ placeId: p1, status: 'dismissed' })
    const today = await getBoard(ctx.db, 'all', NOW)
    expect(today.rows.map((r) => r.listingId)).toEqual([normal.id, dismissedToday.id])
    expect(today.newToday).toBe(1)

    const old = await listing(p3, { matchedAt: T0759 })
    await ctx.db
      .insert(listingMarks)
      .values({ placeId: p3, status: 'dismissed', updatedAt: new Date('2026-12-14T10:00:00Z') })
    expect(allRows(await getBoard(ctx.db, 'all', NOW)).map((r) => r.listingId)).not.toContain(old.id)

    const p4 = await place()
    const kept = await listing(p4, { matchedAt: T0759 })
    await ctx.db
      .insert(listingMarks)
      .values({ placeId: p4, status: 'dismissed', updatedAt: new Date('2026-12-15T01:00:00Z') })
    expect(allRows(await getBoard(ctx.db, 'all', NOW)).map((r) => r.listingId)).toEqual([normal.id, dismissedToday.id, kept.id]) // 今天才按不要的留著
  })

  it('keeps delisted favorites in favorites with 已下架 and locates them', async () => {
    const p = await place()
    const l = await listing(p, { matchedAt: new Date('2026-12-01T00:00:00Z'), delistedAt: T0759 })
    await ctx.db.insert(listingMarks).values({ placeId: p, status: 'favorite' })
    const fav = await getBoard(ctx.db, 'favorites', NOW)
    expect(allRows(fav)[0].tags).toContain('已下架')
    expect(await locateListing(ctx.db, l.id, NOW)).toEqual({ tab: 'favorites', placeId: p })
  })

  it('locateListing follows the newer listing and returns null when absent', async () => {
    const p = await place()
    const old = await listing(p, { firstSeenAt: new Date('2026-12-01T00:00:00Z'), matchedAt: T0759 })
    await listing(p, { firstSeenAt: new Date('2026-12-10T00:00:00Z'), matchedAt: T0800 })
    expect(await locateListing(ctx.db, old.id, NOW)).toEqual({ tab: 'all', placeId: p })
    expect(await locateListing(ctx.db, 9999, NOW)).toBeNull()
    const hidden = await listing(await place(), { matched: false })
    expect(await locateListing(ctx.db, hidden.id, NOW)).toBeNull()
  })

  it('skips paused runs for lastRun', async () => {
    await ctx.db.insert(crawlRuns).values({ status: 'error', startedAt: new Date('2026-12-14T10:00:00Z') })
    await ctx.db.insert(crawlRuns).values({ status: 'paused', startedAt: new Date('2026-12-14T12:00:00Z') })
    const b = await getBoard(ctx.db, 'all', NOW)
    expect(b.lastRun).toEqual({ at: new Date('2026-12-14T10:00:00Z'), ok: false })
    await ctx.db.delete(crawlRuns)
    expect((await getBoard(ctx.db, 'all', NOW)).lastRun).toBeNull()
  })
})

describe('one list, sorted', () => {
  const at = (h: number) => new Date(`2026-12-15T0${h}:00:00Z`)
  const ids = async (sort?: Parameters<typeof getBoard>[3]) => (await getBoard(ctx.db, 'all', NOW, sort)).rows.map((r) => r.listingId)

  it('lists every district together, newest first, and sorts by rent, area or distance', async () => {
    // 南港車站在 25.0529, 121.607
    const a = await listing(await place(), { matchedAt: at(1), sectionId: 27, price: 20000, extraFee: null, areaPing: '15', lat: 25.0529, lng: 121.6170 })
    const b = await listing(await place(), { matchedAt: at(3), sectionId: 11, price: 14000, extraFee: 3000, areaPing: '25', lat: 25.0529, lng: 121.6080 })
    const c = await listing(await place(), { matchedAt: at(2), sectionId: 10, price: 16000, extraFee: null, areaPing: null, lat: null, lng: null })
    expect(await ids()).toEqual([b.id, c.id, a.id])
    expect(await ids('price')).toEqual([c.id, b.id, a.id]) // 加管理費：16,000、17,000、20,000
    expect(await ids('area')).toEqual([b.id, a.id, c.id]) // 沒有坪數的排最後
    expect(await ids('near')).toEqual([b.id, a.id, c.id]) // 沒有座標的排最後
  })

  it('keeps dismissed rows last under every sort', async () => {
    const p = await place()
    const cheap = await listing(p, { matchedAt: at(1), price: 9000 })
    const other = await listing(await place(), { matchedAt: at(1), price: 15000 })
    await ctx.db.insert(listingMarks).values({ placeId: p, status: 'dismissed' })
    expect(await ids('price')).toEqual([other.id, cheap.id])
  })
})

describe('favorites in today', () => {
  it('a favorite matched today is in both today and favorites and counts in newCount', async () => {
    const p = await place()
    const l = await listing(p, { matchedAt: T0800 })
    await ctx.db.insert(listingMarks).values({ placeId: p, status: 'favorite' })
    const today = await getBoard(ctx.db, 'all', NOW)
    expect(allRows(today).map((r) => r.listingId)).toEqual([l.id])
    expect(today.newToday).toBe(1)
    expect(allRows(await getBoard(ctx.db, 'favorites', NOW)).map((r) => r.listingId)).toEqual([l.id])
    expect(await locateListing(ctx.db, l.id, NOW)).toEqual({ tab: 'all', placeId: p })
  })
})

describe('old listing id after repost', () => {
  it('detail resolves to the newest listing of the place', async () => {
    const p = await place()
    const old = await listing(p, { firstSeenAt: new Date('2026-12-01T00:00:00Z') })
    const newer = await listing(p, { firstSeenAt: new Date('2026-12-10T00:00:00Z'), isRepost: true })
    const d = await getListingDetail(ctx.db, old.id, NOW)
    expect(d?.listingId).toBe(newer.id)
    expect(d?.tags).toContain('重新刊登')
  })
})

describe('getListingDetail / getCompare', () => {
  it('lists price drops across the place and delisted flag', async () => {
    const p = await place()
    const a = await listing(p, { firstSeenAt: new Date('2026-12-01T00:00:00Z') })
    const b = await listing(p, {
      firstSeenAt: new Date('2026-12-02T00:00:00Z'),
      photoUrls: ['x', 'y'],
      elevator: true,
      delistedAt: T0759,
    })
    const at = (h: number) => new Date(`2026-12-1${h}T00:00:00Z`)
    await ctx.db.insert(priceHistory).values([
      { listingId: a.id, price: 18000, observedAt: at(1) },
      { listingId: a.id, price: 17000, observedAt: at(2) },
      { listingId: b.id, price: 17500, observedAt: at(3) },
      { listingId: b.id, price: 16000, observedAt: at(4) },
    ])
    const d = await getListingDetail(ctx.db, a.id, NOW)
    expect(d?.priceDrops.map((x) => [x.from, x.to])).toEqual([[18000, 17000], [17500, 16000]])
    expect(d?.allPhotos).toEqual(['x', 'y'])
    expect(d?.delisted).toBe(true)
    expect(d?.elevator).toBe(true)
    expect(await getListingDetail(ctx.db, 9999, NOW)).toBeNull()
  })

  it('compare returns requested places in order', async () => {
    const p1 = await place()
    const p2 = await place()
    const l1 = await listing(p1)
    const l2 = await listing(p2)
    const r = await getCompare(ctx.db, [p2, p1, 9999], NOW)
    expect(r.map((x) => x.listingId)).toEqual([l2.id, l1.id])
    expect(await getCompare(ctx.db, [], NOW)).toEqual([])
  })
})
