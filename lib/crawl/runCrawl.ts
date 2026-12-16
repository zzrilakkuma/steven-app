import { and, asc, desc, eq, gte, inArray, isNotNull, isNull } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { crawlRuns, listingMarks, listings, places, priceHistory, settings } from '@/db/schema'
import { parseDetailPage } from '@/lib/591/detailPage'
import { parseListPage } from '@/lib/591/listPage'
import { BlockedError, listUrl, PAGE_SIZE, SEARCH_GROUPS, SECTION_NAMES } from '@/lib/591/search'
import type { ListingDetail, ListItem } from '@/lib/591/types'
import { detailStage, listStage, type Verdict } from '@/lib/criteria'
import { fingerprint, samePlace } from '@/lib/fingerprint'
import { listingSummary, planPushes, type NotifyEvent, type PushMessage } from '@/lib/notify/plan'

export type CrawlDeps = { db: Db; fetchHtml: (url: string) => Promise<string>; now: () => Date; maxPages?: number }
export type CrawlResult = { status: 'ok' | 'blocked' | 'error' | 'paused'; pushes: PushMessage[]; runId: number }

export const DETAIL_RETRY_REASON = '詳細頁抓不到，下輪重試'
export const DETAIL_GIVE_UP_REASON = '詳細頁一直抓不到，不再重試'
export const DETAIL_GIVE_UP_AFTER = 3
const DEFAULT_MAX_PAGES = 10

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type ListingRow = typeof listings.$inferSelect

type Run = {
  deps: CrawlDeps
  now: Date
  claimed: Set<string> // 本輪已處理過的 sourceId（跨組去重）
  seen: number
  newCount: number
  matchedCount: number
  fresh: NotifyEvent[]
  notes: string[]
  detailFailures: number // 本輪詳細頁解析/抓取失敗總數
  detailStreak: number // 目前連續失敗數
}

const HELD_MAX_AGE_MS = 3 * 3600_000 // 扣住的新物件只在「本輪或上一輪還在列表上」時才留
const MAX_DETAIL_FAILURES = 3
const MAX_DETAIL_STREAK = 2

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const detailUrl = (sourceId: string) => `https://rent.591.com.tw/${sourceId}`

function summary(i: { sectionId: number | null; price: number | null; areaPing: number | string | null; floorText: string | null }) {
  return listingSummary({
    sectionName: SECTION_NAMES[i.sectionId ?? -1] ?? '',
    price: i.price ?? 0,
    areaPing: Number(i.areaPing ?? 0),
    floorText: i.floorText ?? '',
  })
}

/** 列表上拿得到的欄位（每輪都用最新列表資料覆寫）。 */
function listFields(item: ListItem, now: Date) {
  return {
    title: item.title,
    url: item.url,
    price: item.price,
    priceText: item.priceText,
    extraFee: item.extraFee,
    extraFeeText: item.extraFeeText,
    priceContainText: item.priceContainText,
    floorText: item.floorText,
    areaPing: item.areaPing == null ? null : String(item.areaPing),
    layoutText: item.layoutText,
    kind: item.kind,
    address: item.address,
    regionId: item.regionId,
    sectionId: item.sectionId,
    posterRole: item.posterRole,
    posterText: item.posterText,
    tags: item.tags,
    lastSeenAt: now,
  }
}

/** 由資料庫列還原成 listStage 需要的欄位，用來判斷「上一輪列表階段是否通過」。 */
function rowAsItem(r: ListingRow): ListItem {
  return {
    sourceId: r.sourceId, title: r.title ?? '', url: detailUrl(r.sourceId),
    price: r.price, priceText: r.priceText ?? '', priceContainText: r.priceContainText,
    extraFee: r.extraFee, extraFeeText: r.extraFeeText, floorText: r.floorText ?? '',
    areaPing: r.areaPing == null ? null : Number(r.areaPing), layoutText: r.layoutText ?? '',
    kind: r.kind as ListItem['kind'],
    address: r.address ?? '', regionId: r.regionId ?? 0, sectionId: r.sectionId ?? 0,
    posterRole: (r.posterRole ?? 'other') as ListItem['posterRole'], posterText: r.posterText ?? '',
    tags: r.tags ?? [], photoUrls: r.photoUrls ?? [], surrounding: { kind: null, name: null, meters: null },
  }
}

type Judged = { ok: false; note: string; fetchFailed: boolean } | { ok: true; detail: ListingDetail; verdict: Verdict }

/**
 * 抓詳細頁並跑詳細階段。BlockedError 往外丟（整輪停）；其他失敗回 ok:false（本輪記成下輪重試）。
 * priorFails 是這間之前已失敗的次數：只有從沒失敗過的（0）才計入本輪被擋判斷，
 * 免得一間一直壞掉的頁面每小時都把整輪誤判成被擋。
 */
async function judgeDetail(run: Run, item: ListItem, priorFails: number): Promise<Judged> {
  let detail: ListingDetail
  try {
    detail = parseDetailPage(await run.deps.fetchHtml(item.url))
  } catch (e) {
    if (e instanceof BlockedError) throw e
    // 詳細頁出驗證碼只會表現成解析失敗：連續或累積失敗太多就視為被擋，整輪停
    if (priorFails === 0) {
      run.detailFailures++
      run.detailStreak++
      if (run.detailFailures >= MAX_DETAIL_FAILURES || run.detailStreak >= MAX_DETAIL_STREAK)
        throw new BlockedError('連續詳細頁解析失敗，疑似被擋')
    }
    return { ok: false, fetchFailed: true, note: `詳細頁 ${item.sourceId} 抓取或解析失敗：${message(e)}` }
  }
  if (priorFails === 0) run.detailStreak = 0
  // 列表上還在、詳細頁卻說下架：不確定，下輪再看
  if (detail.gone) return { ok: false, fetchFailed: false, note: `詳細頁 ${item.sourceId} 顯示下架但仍在列表上` }
  return { ok: true, detail, verdict: detailStage(item, detail) }
}

function detailFields(d: ListingDetail, item: ListItem) {
  return {
    lat: d.lat,
    lng: d.lng,
    elevator: d.elevator === 'yes' ? true : d.elevator === 'no' ? false : null,
    genderRestriction: d.genderRestriction,
    outsideWindow: d.outsideWindow,
    photoUrls: d.photoUrls.length > 0 ? d.photoUrls : item.photoUrls,
    ...(d.nearestMetro ? { metroName: d.nearestMetro.name, metroMeters: Math.round(d.nearestMetro.meters) } : {}),
  }
}

/** 找同一間的既有 place（需要座標）；找不到就開新的。 */
async function resolvePlace(tx: Tx, item: ListItem, d: ListingDetail): Promise<{ placeId: number; isRepost: boolean }> {
  const fp = fingerprint(item)
  const candidates = await tx.select().from(places).where(eq(places.fingerprint, fp)).orderBy(asc(places.id))
  const me = { fp, lat: d.lat, lng: d.lng }
  const found = candidates.find((p) => samePlace(me, { fp: p.fingerprint ?? '', lat: p.lat, lng: p.lng }))
  if (found) return { placeId: found.id, isRepost: true }
  const [p] = await tx.insert(places).values({ fingerprint: fp, lat: d.lat, lng: d.lng }).returning({ id: places.id })
  return { placeId: p.id, isRepost: false }
}

/** 抓取失敗累計次數與對應的未符合原因；累積到上限就放棄，不再重試。 */
function failFields(priorFails: number) {
  const detailFailCount = priorFails + 1
  return { detailFailCount, rejectReason: detailFailCount >= DETAIL_GIVE_UP_AFTER ? DETAIL_GIVE_UP_REASON : DETAIL_RETRY_REASON }
}

const matchFields = (v: Verdict, now: Date) =>
  v.ok ? { matched: true, rejectReason: null, matchedAt: now } : { matched: false, rejectReason: v.reason }

async function processNew(run: Run, item: ListItem, verdict: Verdict) {
  const { db } = run.deps
  const judged = verdict.ok ? await judgeDetail(run, item, 0) : null
  const metro = item.surrounding.kind === 'metro' && item.surrounding.name
    ? { metroName: item.surrounding.name, metroMeters: item.surrounding.meters == null ? null : Math.round(item.surrounding.meters) }
    : {}
  const written = await db.transaction(async (tx) => {
    let values: typeof listings.$inferInsert = {
      sourceId: item.sourceId,
      ...listFields(item, run.now),
      photoUrls: item.photoUrls,
      ...metro,
      firstSeenAt: run.now,
    }
    let isRepost = false
    if (!verdict.ok) values = { ...values, matched: false, rejectReason: verdict.reason }
    else if (!judged!.ok)
      values = { ...values, matched: false, ...(judged!.fetchFailed ? failFields(0) : { rejectReason: DETAIL_RETRY_REASON }) }
    else {
      const place = await resolvePlace(tx, item, judged!.detail)
      isRepost = place.isRepost
      values = { ...values, ...detailFields(judged!.detail, item), ...place, ...matchFields(judged!.verdict, run.now) }
    }
    const [l] = await tx.insert(listings).values(values).returning({ id: listings.id, matched: listings.matched })
    await tx.insert(priceHistory).values({ listingId: l.id, price: item.price, observedAt: run.now })
    const event = l.matched && !isRepost ? ({ kind: 'new', listingId: l.id, summary: summary(item) } as const) : null
    return { matched: l.matched, event }
  })
  run.newCount++
  if (written.matched) run.matchedCount++
  const event = written.event
  if (judged && !judged.ok) run.notes.push(judged.note)
  if (event) run.fresh.push(event)
}

async function processKnown(run: Run, item: ListItem, verdict: Verdict, existing: ListingRow) {
  const { db } = run.deps
  // rematch 候選：原本不符合、這次列表過，而且上次是「列表階段沒過」或「詳細頁沒抓到」。
  // 詳細階段已判不符合的（太遠、限女…）不每輪重抓詳細頁。
  // 已放棄的（DETAIL_GIVE_UP_REASON）不是候選，除非列表資料變過（上次列表階段沒過）才再給一次機會、計數歸零。
  const listChanged = !listStage(rowAsItem(existing)).ok
  const candidate =
    !existing.matched && verdict.ok && (existing.rejectReason === DETAIL_RETRY_REASON || listChanged)
  const priorFails = listChanged ? 0 : existing.detailFailCount
  const judged = candidate ? await judgeDetail(run, item, priorFails) : null

  const { event, nowMatched } = await db.transaction(async (tx) => {
    let values: Partial<typeof listings.$inferInsert> = listFields(item, run.now)
    let event: NotifyEvent | null = null
    let nowMatched = false
    if (existing.matched) values.outOfCriteria = !verdict.ok
    else if (!verdict.ok) values.rejectReason = verdict.reason
    else if (judged && !judged.ok) {
      if (judged.fetchFailed) Object.assign(values, failFields(priorFails))
      else Object.assign(values, { rejectReason: DETAIL_RETRY_REASON, detailFailCount: priorFails })
    }
    else if (judged && judged.ok) {
      const place = existing.placeId
        ? { placeId: existing.placeId, isRepost: existing.isRepost }
        : await resolvePlace(tx, item, judged.detail)
      values = { ...values, ...detailFields(judged.detail, item), ...place, ...matchFields(judged.verdict, run.now), detailFailCount: 0 }
      if (judged.verdict.ok) {
        nowMatched = true
        if (!place.isRepost) {
          const neverJudged = existing.rejectReason === DETAIL_RETRY_REASON
          if (neverJudged && !existing.notifiedAt) event = { kind: 'new', listingId: existing.id, summary: summary(item) }
          if (!neverJudged && !existing.rematchNotifiedAt)
            event = { kind: 'rematch', listingId: existing.id, summary: summary(item) }
        }
      }
    }
    await tx.update(listings).set(values).where(eq(listings.id, existing.id))
    if (existing.price !== item.price) {
      await tx.insert(priceHistory).values({ listingId: existing.id, price: item.price, observedAt: run.now })
    }
    return { event, nowMatched }
  })
  if (nowMatched) run.matchedCount++
  if (judged && !judged.ok) run.notes.push(judged.note)
  if (event) run.fresh.push(event)
}

async function processItem(run: Run, item: ListItem) {
  const verdict = listStage(item)
  const [existing] = await run.deps.db.select().from(listings).where(eq(listings.sourceId, item.sourceId))
  if (existing) await processKnown(run, item, verdict, existing)
  else await processNew(run, item, verdict)
}

async function crawlGroup(run: Run, group: (typeof SEARCH_GROUPS)[number]) {
  const maxPages = run.deps.maxPages ?? DEFAULT_MAX_PAGES
  let lastPage = 1
  for (let page = 1; page <= lastPage; page++) {
    const { total, items } = parseListPage(await run.deps.fetchHtml(listUrl(group, page)))
    if (page === 1) {
      const pages = Math.ceil(total / PAGE_SIZE)
      lastPage = Math.min(pages, maxPages)
      if (pages > maxPages) run.notes.push(`${group.name}共 ${pages} 頁，超過上限只抓 ${maxPages} 頁`)
    }
    for (const item of items) {
      if (run.claimed.has(item.sourceId)) continue
      run.claimed.add(item.sourceId)
      await processItem(run, item)
      run.seen++
    }
  }
}

const GONE_STRIKES_TO_DELIST = 2

/** 收藏 place 的最新一筆刊登若未下架，抓詳細頁；連續 GONE_STRIKES_TO_DELIST 輪 gone=true 才記下架（維護頁或暫時性錯誤頁可能誤判，寧可漏推）。 */
async function checkFavorites(run: Run) {
  const { db } = run.deps
  const favs = await db.select({ placeId: listingMarks.placeId }).from(listingMarks).where(eq(listingMarks.status, 'favorite'))
  for (const { placeId } of favs) {
    const [latest] = await db
      .select()
      .from(listings)
      .where(eq(listings.placeId, placeId))
      .orderBy(desc(listings.firstSeenAt), desc(listings.id))
      .limit(1)
    if (!latest || latest.delistedAt) continue
    let gone: boolean
    try {
      gone = parseDetailPage(await run.deps.fetchHtml(latest.url || detailUrl(latest.sourceId))).gone
    } catch (e) {
      if (e instanceof BlockedError) throw e
      run.notes.push(`收藏 ${latest.sourceId} 下架檢查失敗，略過：${message(e)}`)
      continue
    }
    if (!gone) {
      if (latest.goneStrikes > 0) await db.update(listings).set({ goneStrikes: 0 }).where(eq(listings.id, latest.id))
      continue
    }
    const strikes = latest.goneStrikes + 1
    if (strikes < GONE_STRIKES_TO_DELIST) {
      await db.update(listings).set({ goneStrikes: strikes }).where(eq(listings.id, latest.id))
      continue
    }
    await db.update(listings).set({ goneStrikes: strikes, delistedAt: run.now }).where(eq(listings.id, latest.id))
    if (!latest.delistedNotifiedAt) run.fresh.push({ kind: 'delisted', listingId: latest.id, summary: summary(latest) })
  }
}

/** 之前的輪次沒送出（夜間扣住或送失敗）的事件；排除本輪 fresh 已有的 listingId。 */
async function loadHeld(db: Db, now: Date, exclude: Set<number>): Promise<NotifyEvent[]> {
  const pendingNew = await db
    .select()
    .from(listings)
    .where(
      and(
        eq(listings.matched, true),
        isNull(listings.notifiedAt),
        eq(listings.isRepost, false),
        eq(listings.outOfCriteria, false), // 扣住期間已超過條件：寧可漏推
        isNull(listings.delistedAt),
        gte(listings.lastSeenAt, new Date(now.getTime() - HELD_MAX_AGE_MS)), // 太久沒在列表上的不補推
      ),
    )
    .orderBy(asc(listings.id))
  const pendingDelisted = await db
    .select({ l: listings })
    .from(listings)
    .innerJoin(listingMarks, eq(listingMarks.placeId, listings.placeId))
    .where(and(isNotNull(listings.delistedAt), isNull(listings.delistedNotifiedAt), eq(listingMarks.status, 'favorite')))
    .orderBy(asc(listings.id))
  return [
    ...pendingNew.map((l) => ({ kind: 'new' as const, listingId: l.id, summary: summary(l) })),
    ...pendingDelisted.map(({ l }) => ({ kind: 'delisted' as const, listingId: l.id, summary: summary(l) })),
  ].filter((e) => !exclude.has(e.listingId))
}

export async function runCrawl(deps: CrawlDeps): Promise<CrawlResult> {
  const { db } = deps
  const startedAt = deps.now()
  const [cfg] = await db.select().from(settings).where(eq(settings.id, 1))
  if (cfg?.searchPaused) {
    const [r] = await db
      .insert(crawlRuns)
      .values({ startedAt, finishedAt: deps.now(), status: 'paused' })
      .returning({ id: crawlRuns.id })
    return { status: 'paused', pushes: [], runId: r.id }
  }

  const run: Run = { deps, now: startedAt, claimed: new Set(), seen: 0, newCount: 0, matchedCount: 0, fresh: [], notes: [], detailFailures: 0, detailStreak: 0 }
  let status: CrawlResult['status'] = 'ok'
  try {
    for (const group of SEARCH_GROUPS) await crawlGroup(run, group)
    await checkFavorites(run)
  } catch (e) {
    status = e instanceof BlockedError ? 'blocked' : 'error'
    run.notes.unshift(`${e instanceof Error ? e.name : 'Error'}：${message(e)}`)
  }

  // 已寫入的資料不論本輪是否中斷都照常規劃推播（每筆物件是完整判斷後才寫入的）
  let pushes: PushMessage[] = []
  try {
    const held = await loadHeld(db, run.now, new Set(run.fresh.map((e) => e.listingId)))
    const quiet = { start: cfg?.quietStart ?? 23, end: cfg?.quietEnd ?? 8 }
    pushes = planPushes(run.now, run.fresh, held, quiet).send
  } catch (e) {
    status = 'error'
    run.notes.push(`規劃推播失敗：${message(e)}`)
  }

  const [r] = await db
    .insert(crawlRuns)
    .values({
      startedAt,
      finishedAt: deps.now(),
      status,
      seen: run.seen,
      newCount: run.newCount,
      matchedCount: run.matchedCount,
      pushedCount: pushes.length, // 規劃數；scripts/crawl.ts 送完後會改寫成實際送出數
      error: run.notes.length > 0 ? run.notes.join('\n') : null,
    })
    .returning({ id: crawlRuns.id })
  return { status, pushes, runId: r.id }
}

/** 推播送成功後呼叫。rematch 同時寫 notified_at，避免之後被當 held 再推。 */
export async function markNotified(db: Db, listingIds: number[], kind: NotifyEvent['kind'], at: Date): Promise<void> {
  if (listingIds.length === 0) return
  const set =
    kind === 'new' ? { notifiedAt: at }
      : kind === 'rematch' ? { notifiedAt: at, rematchNotifiedAt: at }
      : { delistedNotifiedAt: at }
  await db.update(listings).set(set).where(inArray(listings.id, listingIds))
}
