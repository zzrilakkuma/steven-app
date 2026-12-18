import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { asc, eq } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { crawlRuns, listingMarks, listings, places, priceHistory, settings } from '@/db/schema'
import { listUrl, SEARCH_GROUPS } from '@/lib/591/search'
import { DETAIL_GIVE_UP_AFTER, DETAIL_GIVE_UP_REASON, markNotified, runCrawl } from '@/lib/crawl/runCrawl'
import type { Db } from '@/db/client'
import {
  defaultCoords, detailHtml, fake591, fixture, listHtml, REAL_DETAILS, REAL_LISTS, row, TPE_02, TPE_08, TPE_10,
} from './helpers'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
let db: Db

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
  db = ctx.db as unknown as Db
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const taipei = SEARCH_GROUPS.find((g) => g.name === '台北')!
const allListings = () => db.select().from(listings).orderBy(asc(listings.id))
const bySource = async (sourceId: string) => (await db.select().from(listings).where(eq(listings.sourceId, sourceId)))[0]
const runRow = async (id: number) => (await db.select().from(crawlRuns).where(eq(crawlRuns.id, id)))[0]
const realRun = (now = TPE_10, details: Record<string, string> = {}) => {
  const f = fake591({ lists: REAL_LISTS, details: { ...REAL_DETAILS, ...details } })
  return { f, run: () => runCrawl({ db, fetchHtml: f.fetchHtml, now: () => now }) }
}
const ids = (pushes: { listingIds: number[] }[]) => pushes.flatMap((p) => p.listingIds).sort((a, b) => a - b)

describe('runCrawl', () => {
  it('first run inserts and plans pushes', async () => {
    const { f, run } = realRun()
    const res = await run()
    expect(res.status).toBe('ok')

    const rows = await allListings()
    expect(rows).toHaveLength(17) // 台北 10 + 汐止 7，去重後
    for (const r of rows.filter((r) => !r.matched)) expect(r.rejectReason).toBeTruthy()
    const matched = rows.filter((r) => r.matched)
    expect(matched).toHaveLength(7) // 汐止 4 + 台北 3
    for (const r of matched) {
      expect(r.placeId).not.toBeNull()
      expect(r.lat).not.toBeNull()
      expect(r.isRepost).toBe(false)
    }
    expect((await bySource('22500058')).rejectReason).toBe('離南港車站超過 1.5 公里')
    expect(await bySource('22491973')).toMatchObject({ matched: true, rejectReason: null }) // 沒有租補標記的台北物件
    expect((await bySource('22492742')).rejectReason).toBe('電梯不明，超過 4 樓')
    expect((await bySource('22420140')).rejectReason).toBe('電梯不明，超過 4 樓')
    expect(await bySource('22482753')).toMatchObject({
      title: '#汐科站獨立套房(已收定暫停帶看)',
      url: 'https://rent.591.com.tw/22482753',
    })

    // >3 → 合併成 1 則
    expect(res.pushes).toHaveLength(1)
    expect(res.pushes[0].title).toBe('這小時有 7 間新的')
    expect(ids(res.pushes)).toEqual(matched.map((r) => r.id))

    // 列表階段通過的才抓詳細頁（汐止 5 筆、台北 5 筆），台北一頁就夠（total 10）
    expect(f.detailCalls()).toHaveLength(10)
    expect(f.calls).not.toContain(listUrl(taipei, 2))

    expect(await db.select().from(priceHistory)).toHaveLength(17)
    const cr = await runRow(res.runId)
    expect(cr).toMatchObject({ status: 'ok', seen: 17, newCount: 17, matchedCount: 7, pushedCount: 1 })
    expect(cr.finishedAt).not.toBeNull()
  })

  it('≤3 matched → one push per listing titled 新物件', async () => {
    const f = fake591({ lists: { 汐止: [listHtml(2, [row('900001'), row('900002')])] } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(res.pushes.map((p) => p.title)).toEqual(['新物件', '新物件'])
    expect(res.pushes[0].body).toBe('汐止區 16,000 元/月・12坪，3F/7F')
  })

  it('second identical run pushes nothing', async () => {
    const first = await realRun().run()
    await markNotified(db, ids(first.pushes), 'new', TPE_10)
    const { f, run } = realRun()
    const second = await run()
    expect(second.status).toBe('ok')
    expect(second.pushes).toEqual([])
    expect(f.detailCalls()).toEqual([]) // 已知物件不重抓詳細頁
    expect(await allListings()).toHaveLength(17)
    expect(await db.select().from(priceHistory)).toHaveLength(17)
    expect(await runRow(second.runId)).toMatchObject({ seen: 17, newCount: 0, matchedCount: 0, pushedCount: 0 })
  })

  it('does not re-notify after partial failure', async () => {
    const first = await realRun().run()
    const all = ids(first.pushes)
    await markNotified(db, all.slice(0, 3), 'new', TPE_10)
    const second = await realRun().run()
    expect(ids(second.pushes)).toEqual(all.slice(3))
  })

  it('price drop rematch', async () => {
    const at = (price: string) => fake591({ lists: { 汐止: [listHtml(1, [row('900001', { price })])] } })
    const f1 = at('23,000')
    const r1 = await runCrawl({ db, fetchHtml: f1.fetchHtml, now: () => TPE_10 })
    expect(r1.pushes).toEqual([])
    expect(f1.detailCalls()).toEqual([])
    expect(await bySource('900001')).toMatchObject({ matched: false, rejectReason: '租金加管理費超過 22,000' })

    const r2 = await runCrawl({ db, fetchHtml: at('17,500').fetchHtml, now: () => TPE_10 })
    expect(r2.pushes).toHaveLength(1)
    expect(r2.pushes[0].title).toBe('降價後符合')
    const l = await bySource('900001')
    expect(l).toMatchObject({ matched: true, rejectReason: null, price: 17500 })
    expect(r2.pushes[0].listingIds).toEqual([l.id])
    const hist = await db.select().from(priceHistory).where(eq(priceHistory.listingId, l.id))
    expect(hist.map((h) => h.price).sort()).toEqual([17500, 23000])

    await markNotified(db, [l.id], 'rematch', TPE_10)
    const after = await bySource('900001')
    expect(after.rematchNotifiedAt).not.toBeNull()
    expect(after.notifiedAt).not.toBeNull()
    const r3 = await runCrawl({ db, fetchHtml: at('17,500').fetchHtml, now: () => TPE_10 })
    expect(r3.pushes).toEqual([])
    expect(await db.select().from(priceHistory).where(eq(priceHistory.listingId, l.id))).toHaveLength(2)
  })

  it('rematch held overnight is sent once in the morning', async () => {
    const at = (price: string) => fake591({ lists: { 汐止: [listHtml(1, [row('900001', { price })])] } })
    await runCrawl({ db, fetchHtml: at('23,000').fetchHtml, now: () => TPE_10 })
    const night = await runCrawl({ db, fetchHtml: at('17,500').fetchHtml, now: () => TPE_02 })
    expect(night.pushes).toEqual([])
    const morning = await runCrawl({ db, fetchHtml: at('17,500').fetchHtml, now: () => TPE_08 })
    expect(morning.pushes).toHaveLength(1)
    await markNotified(db, morning.pushes[0].listingIds, 'new', TPE_08)
    const later = await runCrawl({ db, fetchHtml: at('17,500').fetchHtml, now: () => TPE_10 })
    expect(later.pushes).toEqual([])
  })

  it('matched listing that goes over budget is flagged, not pushed', async () => {
    const at = (price: string) => fake591({ lists: { 汐止: [listHtml(1, [row('900001', { price })])] } })
    const r1 = await runCrawl({ db, fetchHtml: at('17,000').fetchHtml, now: () => TPE_02 }) // 夜裡，還沒推
    expect(r1.pushes).toEqual([])
    const r2 = await runCrawl({ db, fetchHtml: at('23,000').fetchHtml, now: () => TPE_08 })
    expect(r2.pushes).toEqual([]) // 已超過條件：寧可漏推
    expect(await bySource('900001')).toMatchObject({ matched: true, outOfCriteria: true, price: 23000 })
    const r3 = await runCrawl({ db, fetchHtml: at('17,000').fetchHtml, now: () => TPE_10 })
    expect(await bySource('900001')).toMatchObject({ matched: true, outOfCriteria: false })
    expect(r3.pushes).toHaveLength(1) // 回到條件內、從沒推過 → 補推一次
  })

  it('repost is not pushed', async () => {
    const coords = { lat: 25.0535, lng: 121.6105 }
    const [p] = await db
      .insert(places)
      .values({ fingerprint: '27|汐止區-新台五路二段|13F/25F|12|1房1廳', lat: coords.lat, lng: coords.lng + 0.0001 })
      .returning()
    const res = await realRun(TPE_10, { '22387475': detailHtml(coords) }).run()
    const l = await bySource('22387475')
    expect(l).toMatchObject({ placeId: p.id, isRepost: true, matched: true, rejectReason: null })
    expect(ids(res.pushes)).not.toContain(l.id)
    expect(ids(res.pushes)).toHaveLength(6)
    // 下一輪也不會當 held 補推
    await markNotified(db, ids(res.pushes), 'new', TPE_10)
    expect((await realRun(TPE_10, { '22387475': detailHtml(coords) }).run()).pushes).toEqual([])
  })

  it('repost that does not match still stores its reject reason', async () => {
    const coords = { lat: 25.0535, lng: 121.6105 }
    const [p] = await db
      .insert(places)
      .values({ fingerprint: '27|汐止區-新台五路二段|13F/25F|12|1房1廳', lat: coords.lat, lng: coords.lng })
      .returning()
    await realRun(TPE_10, { '22387475': detailHtml({ ...coords, title: '套房(限女)' }) }).run()
    expect(await bySource('22387475')).toMatchObject({ placeId: p.id, isRepost: true, matched: false, rejectReason: '限女' })
  })

  it('favorite delisted', async () => {
    const first = await realRun().run()
    await markNotified(db, ids(first.pushes), 'new', TPE_10)
    const fav = await bySource('22387475')
    await db.insert(listingMarks).values({ placeId: fav.placeId!, status: 'favorite' })

    await realRun(TPE_10, { '22387475': fixture('detail-gone') }).run() // 第 1 輪只記一次
    const second = await realRun(TPE_10, { '22387475': fixture('detail-gone') }).run()
    expect(second.status).toBe('ok')
    expect((await bySource('22387475')).delistedAt).not.toBeNull()
    expect(second.pushes).toHaveLength(1)
    expect(second.pushes[0]).toMatchObject({ title: '收藏的物件下架了', listingIds: [fav.id] })

    await markNotified(db, [fav.id], 'delisted', TPE_10)
    expect((await bySource('22387475')).delistedNotifiedAt).not.toBeNull()
    const { f, run } = realRun(TPE_10, { '22387475': fixture('detail-gone') })
    expect((await run()).pushes).toEqual([])
    expect(f.detailCalls()).toEqual([]) // 已下架的收藏不再查
  })

  it('a favorite is marked delisted only after two consecutive gone pages', async () => {
    const first = await realRun().run()
    await markNotified(db, ids(first.pushes), 'new', TPE_10)
    const fav = await bySource('22387475')
    await db.insert(listingMarks).values({ placeId: fav.placeId!, status: 'favorite' })
    const r1 = await realRun(TPE_10, { '22387475': fixture('detail-gone') }).run()
    expect(await bySource('22387475')).toMatchObject({ delistedAt: null, goneStrikes: 1 })
    expect(r1.pushes).toEqual([])
    const r2 = await realRun(TPE_10, { '22387475': fixture('detail-gone') }).run()
    expect((await bySource('22387475')).delistedAt).not.toBeNull()
    expect(r2.pushes).toEqual([expect.objectContaining({ title: '收藏的物件下架了', listingIds: [fav.id] })])
  })

  it('a gone page followed by a normal page resets the strike count', async () => {
    await realRun().run()
    const fav = await bySource('22387475')
    await db.insert(listingMarks).values({ placeId: fav.placeId!, status: 'favorite' })
    await realRun(TPE_10, { '22387475': fixture('detail-gone') }).run()
    await realRun().run()
    expect((await bySource('22387475')).goneStrikes).toBe(0)
    await realRun(TPE_10, { '22387475': fixture('detail-gone') }).run()
    expect(await bySource('22387475')).toMatchObject({ delistedAt: null, goneStrikes: 1 })
  })

  it('favorite still listed is not marked delisted', async () => {
    await realRun().run()
    const fav = await bySource('22387475')
    await db.insert(listingMarks).values({ placeId: fav.placeId!, status: 'favorite' })
    const { f, run } = realRun()
    await run()
    expect(f.detailCalls()).toEqual(['https://rent.591.com.tw/22387475'])
    expect((await bySource('22387475')).delistedAt).toBeNull()
  })

  it('favorite check that cannot parse is skipped, run stays ok', async () => {
    await realRun().run()
    const fav = await bySource('22387475')
    await db.insert(listingMarks).values({ placeId: fav.placeId!, status: 'favorite' })
    const res = await realRun(TPE_10, { '22387475': '<html><body>維護中</body></html>' }).run()
    expect(res.status).toBe('ok')
    expect((await bySource('22387475')).delistedAt).toBeNull()
    expect((await runRow(res.runId)).error).toContain('22387475')
  })

  it('night-held delisted favorite is sent once in the morning', async () => {
    const first = await realRun().run()
    await markNotified(db, ids(first.pushes), 'new', TPE_10)
    const fav = await bySource('22387475')
    await db.insert(listingMarks).values({ placeId: fav.placeId!, status: 'favorite' })
    await realRun(TPE_02, { '22387475': fixture('detail-gone') }).run()
    const night = await realRun(TPE_02, { '22387475': fixture('detail-gone') }).run()
    expect(night.pushes).toEqual([])
    const morning = await realRun(TPE_08).run()
    expect(morning.pushes).toEqual([expect.objectContaining({ title: '收藏的物件下架了', listingIds: [fav.id] })])
  })

  it('paused', async () => {
    await db.update(settings).set({ searchPaused: true }).where(eq(settings.id, 1))
    const { f, run } = realRun()
    const res = await run()
    expect(res).toMatchObject({ status: 'paused', pushes: [] })
    expect(f.calls).toEqual([])
    expect((await runRow(res.runId)).status).toBe('paused')
    expect(await allListings()).toEqual([])
  })

  it('blocked page stops run', async () => {
    const page1 = listHtml(90, [row('800001', { section: 4, address: '松山區-測試路' }), row('800002', { section: 7 })])
    const f = fake591({ lists: { 台北: [page1, fixture('blocked'), listHtml(90, [row('800003', { section: 4 })])] } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(res.status).toBe('blocked')
    expect((await allListings()).map((l) => l.sourceId)).toEqual(['800001', '800002'])
    expect(f.calls).toContain(listUrl(taipei, 2))
    expect(f.calls).not.toContain(listUrl(taipei, 3))
    expect(f.calls.some((u) => u.includes('region=3'))).toBe(false)
    const cr = await runRow(res.runId)
    expect(cr.status).toBe('blocked')
    expect(cr.error).toBeTruthy()
  })

  it('403 on a detail page stops the run; that listing is retried as new next run', async () => {
    const lists = { 汐止: [listHtml(2, [row('900001'), row('900002')])] }
    const f = fake591({ lists, details: { '900002': { status: 403, body: '' } } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(res.status).toBe('blocked')
    expect((await allListings()).map((l) => l.sourceId)).toEqual(['900001'])
    // 計數只算真的寫進去的
    expect(await runRow(res.runId)).toMatchObject({ seen: 1, newCount: 1, matchedCount: 1 })
    const next = await runCrawl({ db, fetchHtml: fake591({ lists }).fetchHtml, now: () => TPE_10 })
    expect(next.status).toBe('ok')
    expect((await bySource('900002')).matched).toBe(true)
    expect(ids(next.pushes)).toEqual([(await bySource('900001')).id, (await bySource('900002')).id].sort((a, b) => a - b))
  })

  it('detail fetch failure stores retry reason, next run picks it up once', async () => {
    const lists = { 汐止: [listHtml(1, [row('900001')])] }
    const r1 = await runCrawl({
      db, fetchHtml: fake591({ lists, details: { '900001': { status: 500, body: '' } } }).fetchHtml, now: () => TPE_10,
    })
    expect(r1.status).toBe('ok')
    expect(r1.pushes).toEqual([])
    expect(await bySource('900001')).toMatchObject({ matched: false, rejectReason: '詳細頁抓不到，下輪重試' })

    const r2 = await runCrawl({ db, fetchHtml: fake591({ lists }).fetchHtml, now: () => TPE_10 })
    expect(r2.pushes).toHaveLength(1)
    expect(r2.pushes[0].title).toBe('新物件') // 從沒判斷完過，不是「降價後符合」
    await markNotified(db, r2.pushes[0].listingIds, 'new', TPE_10)
    const r3 = await runCrawl({ db, fetchHtml: fake591({ lists }).fetchHtml, now: () => TPE_10 })
    expect(r3.pushes).toEqual([])
  })

  it('detail-stage rejects are not re-fetched every run', async () => {
    await realRun().run()
    const { f, run } = realRun()
    await run()
    expect(f.detailCalls()).not.toContain('https://rent.591.com.tw/22500058')
  })

  it('same listing in both groups is stored once and planned once', async () => {
    const both = listHtml(1, [row('900001')])
    const f = fake591({ lists: { 台北: [both], 汐止: [both] } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(await allListings()).toHaveLength(1)
    expect(f.detailCalls()).toEqual(['https://rent.591.com.tw/900001'])
    expect(ids(res.pushes)).toEqual([(await bySource('900001')).id])
    expect(await runRow(res.runId)).toMatchObject({ seen: 1, newCount: 1, matchedCount: 1, pushedCount: 1 })
  })

  it('Taipei listings without the subsidy tag are judged and pushed like any other', async () => {
    const f = fake591({ lists: { 台北: [fixture('list-taipei-p1')] } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    const rows = await allListings()
    expect(rows).toHaveLength(10)
    const matched = rows.filter((r) => r.matched)
    expect(matched).toHaveLength(3)
    expect(f.detailCalls()).toHaveLength(5) // 另外 2 間過了列表階段，樓層太高又沒電梯
    expect(res.pushes).toHaveLength(3)
    for (const r of rows.filter((r) => !r.matched)) expect(r.rejectReason).not.toBe('沒有租金補貼標記')
  })

  it('a suite needs 12 ping, not cooking; a rejected one is not re-fetched every run', async () => {
    const suite = (id: string, area: number) => ({ ...row(id, { section: 4, tags: ['近捷運'], layout: '', area }), kind: 2 })
    const lists = () => ({ 台北套房: [listHtml(2, [suite('800001', 12), suite('800002', 11)])] })
    const f = fake591({ lists: lists() })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(await bySource('800001')).toMatchObject({ matched: true, kind: 'suite', outsideWindow: 'unknown' })
    expect(await bySource('800002')).toMatchObject({ matched: false, rejectReason: '套房不到 12 坪' })
    expect(res.pushes).toHaveLength(1)
    const again = fake591({ lists: lists() })
    await runCrawl({ db, fetchHtml: again.fetchHtml, now: () => new Date(TPE_10.getTime() + 3600_000) })
    expect(again.detailCalls()).toEqual([])
  })

  it('parse error recorded', async () => {
    const f = fake591({ lists: { 台北: ['<html><body>改版了</body></html>'] } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(res.status).toBe('error')
    const cr = await runRow(res.runId)
    expect(cr.status).toBe('error')
    expect(cr.error).toMatch(/__NUXT__/)
  })

  it('night holds then 08:00 digest', async () => {
    const night = await realRun(TPE_02).run()
    expect(night.pushes).toEqual([])
    expect((await runRow(night.runId)).pushedCount).toBe(0)
    const morning = await realRun(TPE_08).run()
    expect(morning.pushes).toHaveLength(1)
    expect(morning.pushes[0].title).toBe('昨晚有 7 間新的')
    expect(morning.pushes[0].listingIds).toHaveLength(7)
  })

  it('held listing that dropped off the list ages out (no subscribers ever)', async () => {
    const listed = fake591({ lists: { 汐止: [listHtml(1, [row('900001')])] } })
    const gone = fake591({ lists: {} })
    const hour = 3600_000
    const r1 = await runCrawl({ db, fetchHtml: listed.fetchHtml, now: () => TPE_10 })
    expect(r1.pushes).toHaveLength(1) // 沒人訂閱，所以沒 markNotified
    const r2 = await runCrawl({ db, fetchHtml: gone.fetchHtml, now: () => new Date(TPE_10.getTime() + hour) })
    expect(r2.pushes).toHaveLength(1) // 上一輪還在列表上，仍扣住
    const r3 = await runCrawl({ db, fetchHtml: gone.fetchHtml, now: () => new Date(TPE_10.getTime() + 4 * hour) })
    expect(r3.pushes).toEqual([])
  })

  it('listing found at 02:00 and still listed at 08:00 is in the 08:00 digest', async () => {
    const lists = { 汐止: [listHtml(2, [row('900001'), row('900002')])] }
    const night = await runCrawl({ db, fetchHtml: fake591({ lists }).fetchHtml, now: () => TPE_02 })
    expect(night.pushes).toEqual([])
    const morning = await runCrawl({ db, fetchHtml: fake591({ lists }).fetchHtml, now: () => TPE_08 })
    expect(morning.pushes).toHaveLength(1)
    expect(morning.pushes[0].title).toBe('昨晚有 2 間新的')
  })

  it('consecutive detail-page parse failures end the run as blocked, keeping written data', async () => {
    const captcha = '<html><body>改版了</body></html>' // 擋頁判斷沒抓到、解析也失敗
    const lists = { 汐止: [listHtml(3, [row('900001'), row('900002'), row('900003')])] }
    const f = fake591({ lists, details: { '900001': captcha, '900002': captcha, '900003': captcha } })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(res.status).toBe('blocked')
    expect((await allListings()).map((l) => l.sourceId)).toEqual(['900001'])
    expect(f.detailCalls()).toHaveLength(2)
    expect((await runRow(res.runId)).error).toMatch(/連續詳細頁解析失敗/)
  })

  it('three non-consecutive detail failures also end the run as blocked', async () => {
    const bad = '<html><body>x</body></html>'
    const ok = (id: string) => detailHtml(defaultCoords(id))
    const rows = ['900001', '900002', '900003', '900004', '900005'].map((id) => row(id))
    const f = fake591({
      lists: { 汐止: [listHtml(5, rows)] },
      details: { '900001': bad, '900002': ok('900002'), '900003': bad, '900004': ok('900004'), '900005': bad },
    })
    const res = await runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 })
    expect(res.status).toBe('blocked')
    expect((await allListings()).map((l) => l.sourceId)).toEqual(['900001', '900002', '900003', '900004'])
  })
  describe('per-listing detail retry cap', () => {
    const bad = '<html><body>x</body></html>'
    const crawl = (lists: NonNullable<Parameters<typeof fake591>[0]>['lists'], details: Record<string, string>) => {
      const f = fake591({ lists, details })
      return runCrawl({ db, fetchHtml: f.fetchHtml, now: () => TPE_10 }).then((res) => ({ res, f }))
    }

    it('a listing whose detail page keeps failing does not mark later runs as blocked', async () => {
      const lists = { 汐止: [listHtml(3, [row('900001'), row('900002'), row('900003')])] }
      const details = { '900001': bad }
      for (let n = 1; n <= DETAIL_GIVE_UP_AFTER; n++) {
        const { res } = await crawl(lists, details)
        expect(res.status).toBe('ok')
        expect((await bySource('900001')).detailFailCount).toBe(n)
      }
      expect(await bySource('900001')).toMatchObject({
        matched: false, rejectReason: DETAIL_GIVE_UP_REASON, detailFailCount: DETAIL_GIVE_UP_AFTER,
      })
      const { res, f } = await crawl(lists, details)
      expect(res.status).toBe('ok')
      expect(f.detailCalls()).not.toContain('https://rent.591.com.tw/900001')
      expect((await bySource('900001')).detailFailCount).toBe(DETAIL_GIVE_UP_AFTER)
    })

    it('two brand-new listings failing back to back still stop the run as blocked', async () => {
      const lists = { 汐止: [listHtml(2, [row('900001'), row('900002')])] }
      const { res } = await crawl(lists, { '900001': bad, '900002': bad })
      expect(res.status).toBe('blocked')
    })

    it('a retrying failure is excluded from block detection: one new failure beside it keeps the run ok', async () => {
      await crawl({ 汐止: [listHtml(1, [row('900001')])] }, { '900001': bad }) // A 第一次失敗，count=1
      const { res } = await crawl({ 汐止: [listHtml(2, [row('900001'), row('900002')])] }, { '900001': bad, '900002': bad })
      expect(res.status).toBe('ok')
      expect((await bySource('900001')).detailFailCount).toBe(2)
      expect((await bySource('900002')).detailFailCount).toBe(1)
    })

    it('a retry failure between two new failures neither resets nor advances the streak', async () => {
      await crawl({ 汐止: [listHtml(1, [row('900001')])] }, { '900001': bad })
      // 新 B（失敗）→ 舊 A（重試失敗）→ 新 C（失敗）：B、C 連續 2 次 → blocked；A 不推進也不重置
      const lists = { 汐止: [listHtml(3, [row('900002'), row('900001'), row('900003')])] }
      const { res } = await crawl(lists, { '900001': bad, '900002': bad, '900003': bad })
      expect(res.status).toBe('blocked')
      expect((await bySource('900001')).detailFailCount).toBe(2) // 沒在 A 就被擋
      expect(await bySource('900002')).toBeDefined()
      expect(await bySource('900003')).toBeUndefined()
    })

    it('a successful detail fetch resets detail_fail_count to 0', async () => {
      const lists = { 汐止: [listHtml(1, [row('900001')])] }
      await crawl(lists, { '900001': bad })
      expect((await bySource('900001')).detailFailCount).toBe(1)
      await crawl(lists, {})
      expect(await bySource('900001')).toMatchObject({ matched: true, detailFailCount: 0 })
    })

    it('a given-up listing gets one fresh chance after its list data leaves and re-enters the criteria', async () => {
      const lists = { 汐止: [listHtml(1, [row('900001')])] }
      for (let n = 0; n < DETAIL_GIVE_UP_AFTER; n++) await crawl(lists, { '900001': bad })
      await crawl({ 汐止: [listHtml(1, [row('900001', { price: '30,000' })])] }, { '900001': bad })
      expect((await bySource('900001')).rejectReason).not.toBe(DETAIL_GIVE_UP_REASON)
      const { f } = await crawl(lists, {})
      expect(f.detailCalls()).toContain('https://rent.591.com.tw/900001')
      expect(await bySource('900001')).toMatchObject({ matched: true, detailFailCount: 0 })
    })
  })
})
