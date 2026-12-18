import { and, asc, desc, eq, inArray, isNotNull, ne, or } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { crawlRuns, listingMarks, listings, priceHistory } from '@/db/schema'
import { huntDayStart } from '@/lib/time'
import { metersToStation } from '@/lib/criteria'
import { arrivedAt, toRowView, type HuntTab, type ListingRow, type ListingRowView, type MarkRow } from './view'

/** 清單的排法。預設「最新」：到手時間新的在前。 */
export const HUNT_SORTS = ['newest', 'price', 'area', 'near'] as const
export type HuntSort = (typeof HUNT_SORTS)[number]

export type HuntBoard = {
  tab: HuntTab
  newToday: number
  rows: ListingRowView[]
  lastRun: { at: Date; ok: boolean } | null
}

type Candidate = { listing: ListingRow; mark: MarkRow | null }

const visible = or(eq(listings.matched, true), eq(listings.outOfCriteria, true))

/** 每個 place 最新一筆可見刊登，附上 mark。沒有 placeId 的跳過。 */
async function latestPerPlace(db: Db, placeIds?: number[]): Promise<Candidate[]> {
  const rows = await db
    .select({ listing: listings, mark: listingMarks })
    .from(listings)
    .leftJoin(listingMarks, eq(listingMarks.placeId, listings.placeId))
    .where(
      and(
        visible,
        isNotNull(listings.placeId),
        placeIds ? inArray(listings.placeId, placeIds) : undefined,
      ),
    )
    .orderBy(desc(listings.firstSeenAt), desc(listings.id))
  const seen = new Set<number>()
  const out: Candidate[] = []
  for (const r of rows) {
    const pid = r.listing.placeId as number
    if (seen.has(pid)) continue
    seen.add(pid)
    out.push(r)
  }
  return out
}

/** 今天到手的（到手時間見 arrivedAt）。開頭句「今天有 N 間新的」數的就是這些。 */
function arrivedToday(c: Candidate, dayStart: Date): boolean {
  const arrived = arrivedAt(c.listing)
  return arrived !== null && arrived >= dayStart
}

/** 分頁是集合：同一個 place 可以同時在全部與收藏。
 *  全部：到手過的都在，除了前幾天按不要的、和已下架的收藏（只留在收藏）。今天按不要的留到明天，方便復原。 */
function inTab(c: Candidate, tab: HuntTab, dayStart: Date): boolean {
  const status = c.mark?.status ?? 'none'
  if (tab === 'favorites') return status === 'favorite'
  if (!arrivedAt(c.listing)) return false
  if (arrivedToday(c, dayStart) || status === 'none') return true
  if (status === 'favorite') return c.listing.delistedAt === null
  return c.mark !== null && c.mark.updatedAt >= dayStart
}

const view = (c: Candidate, dayStart: Date) =>
  toRowView(c.listing, c.mark, { dayStart, isRepost: c.listing.isRepost })

const arrivedMs = (c: Candidate) => arrivedAt(c.listing)?.getTime() ?? 0
const total = (l: ListingRow) => (l.price === null ? null : l.price + (l.extraFee ?? 0))
const meters = (l: ListingRow) => (l.lat === null || l.lng === null ? null : metersToStation({ lat: l.lat, lng: l.lng }))
const negArea = (l: ListingRow) => (l.areaPing === null ? null : -Number(l.areaPing))
/** 由小到大；沒有值的排最後。 */
const lowFirst = (a: number | null, b: number | null) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : a - b)

const SORT_KEY: Record<HuntSort, (a: Candidate, b: Candidate) => number> = {
  newest: () => 0,
  price: (a, b) => lowFirst(total(a.listing), total(b.listing)),
  area: (a, b) => lowFirst(negArea(a.listing), negArea(b.listing)),
  near: (a, b) => lowFirst(meters(a.listing), meters(b.listing)),
}

export async function getBoard(db: Db, tab: HuntTab, now: Date, sort: HuntSort = 'newest'): Promise<HuntBoard> {
  const dayStart = huntDayStart(now)
  const all = await latestPerPlace(db)
  const dismissed = (c: Candidate) => (c.mark?.status === 'dismissed' ? 1 : 0)

  // 不要的沉到最後；同分的照到手時間，新的在前
  const rows = all
    .filter((c) => inTab(c, tab, dayStart))
    .sort((a, b) => dismissed(a) - dismissed(b) || SORT_KEY[sort](a, b) || arrivedMs(b) - arrivedMs(a))
    .map((c) => view(c, dayStart))
  const newToday = all.filter((c) => arrivedToday(c, dayStart) && !dismissed(c)).length

  const [run] = await db
    .select()
    .from(crawlRuns)
    .where(ne(crawlRuns.status, 'paused'))
    .orderBy(desc(crawlRuns.startedAt), desc(crawlRuns.id))
    .limit(1)

  return {
    tab,
    newToday,
    rows,
    lastRun: run ? { at: run.finishedAt ?? run.startedAt, ok: run.status === 'ok' } : null,
  }
}

async function placeOf(db: Db, listingId: number): Promise<number | null> {
  const [l] = await db.select({ placeId: listings.placeId }).from(listings).where(eq(listings.id, listingId))
  return l?.placeId ?? null
}

export async function locateListing(
  db: Db,
  listingId: number,
  now: Date,
): Promise<{ tab: HuntTab; placeId: number } | null> {
  const placeId = await placeOf(db, listingId)
  if (placeId === null) return null
  const [c] = await latestPerPlace(db, [placeId])
  if (!c) return null
  const dayStart = huntDayStart(now)
  const tab = (['all', 'favorites'] as const).find((t) => inTab(c, t, dayStart))
  return tab ? { tab, placeId } : null
}

export async function getListingDetail(db: Db, listingId: number, now: Date) {
  const [requested] = await db.select().from(listings).where(eq(listings.id, listingId))
  if (!requested || requested.placeId === null) return null
  // 舊的推播可能帶舊刊登的 id：改看這個 place 最新的一筆
  const [newest] = await latestPerPlace(db, [requested.placeId])
  const l = newest?.listing ?? requested
  const dayStart = huntDayStart(now)
  const [mark] = await db.select().from(listingMarks).where(eq(listingMarks.placeId, requested.placeId))
  const history = await db
    .select({ price: priceHistory.price, observedAt: priceHistory.observedAt })
    .from(priceHistory)
    .innerJoin(listings, eq(listings.id, priceHistory.listingId))
    .where(eq(listings.placeId, requested.placeId))
    .orderBy(asc(priceHistory.observedAt), asc(priceHistory.id))
  const priceDrops: { from: number; to: number; at: Date }[] = []
  for (let i = 1; i < history.length; i++) {
    const from = history[i - 1].price
    const to = history[i].price
    if (from !== null && to !== null && to < from) priceDrops.push({ from, to, at: history[i].observedAt })
  }
  return {
    ...toRowView(l, mark ?? null, { dayStart, isRepost: l.isRepost }),
    address: l.address ?? '',
    allPhotos: l.photoUrls ?? [],
    priceContainText: l.priceContainText,
    extraFeeText: l.extraFeeText,
    elevator: l.elevator,
    priceDrops,
    delisted: l.delistedAt !== null,
  }
}

export async function getCompare(db: Db, placeIds: number[], now: Date): Promise<ListingRowView[]> {
  if (placeIds.length === 0) return []
  const dayStart = huntDayStart(now)
  const found = await latestPerPlace(db, placeIds)
  return placeIds.flatMap((id) => {
    const c = found.find((x) => x.listing.placeId === id)
    return c ? [view(c, dayStart)] : []
  })
}
