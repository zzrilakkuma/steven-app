import { and, asc, desc, eq, inArray, isNotNull, ne, or } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { crawlRuns, listingMarks, listings, priceHistory } from '@/db/schema'
import { huntDayStart } from '@/lib/time'
import { SECTION_NAMES } from '@/lib/591/search'
import { arrivedAt, toRowView, type HuntTab, type ListingRow, type ListingRowView, type MarkRow } from './view'

export const GROUP_ORDER = [11, 4, 27, 10, 7] as const // 南港、松山、汐止、內湖、信義（設計概念的順序）
export type HuntGroup = {
  sectionId: number
  name: string
  newCount: number
  favoriteCount: number
  rows: ListingRowView[]
}
export type HuntBoard = {
  tab: HuntTab
  newToday: number
  groups: HuntGroup[]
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

/** 分頁是集合：同一個 place 可以同時在今天與收藏。今天只看到手的時間（arrivedAt）。 */
function inTab(c: Candidate, tab: HuntTab, dayStart: Date): boolean {
  const status = c.mark?.status ?? 'none'
  const arrived = arrivedAt(c.listing)
  if (tab === 'favorites') return status === 'favorite'
  if (!arrived) return false
  if (tab === 'today') return arrived >= dayStart
  if (arrived >= dayStart) return false
  return status === 'none' || (status === 'dismissed' && c.mark !== null && c.mark.updatedAt >= dayStart)
}

const view = (c: Candidate, dayStart: Date) =>
  toRowView(c.listing, c.mark, { dayStart, isRepost: c.listing.isRepost })

export async function getBoard(db: Db, tab: HuntTab, now: Date): Promise<HuntBoard> {
  const dayStart = huntDayStart(now)
  const all = await latestPerPlace(db)
  const byGroup = (sectionId: number) => all.filter((c) => c.listing.sectionId === sectionId)

  const groups: HuntGroup[] = GROUP_ORDER.map((sectionId) => {
    const inSection = byGroup(sectionId)
    const newCount = inSection.filter(
      (c) => inTab(c, 'today', dayStart) && c.mark?.status !== 'dismissed',
    ).length
    const favoriteCount = inSection.filter((c) => c.mark?.status === 'favorite').length
    const rows = inSection
      .filter((c) => inTab(c, tab, dayStart))
      .sort((a, b) => {
        const da = a.mark?.status === 'dismissed' ? 1 : 0
        const db_ = b.mark?.status === 'dismissed' ? 1 : 0
        if (da !== db_) return da - db_
        return (arrivedAt(b.listing)?.getTime() ?? 0) - (arrivedAt(a.listing)?.getTime() ?? 0)
      })
      .map((c) => view(c, dayStart))
    return { sectionId, name: (SECTION_NAMES[sectionId] ?? '').replace(/區$/, ''), newCount, favoriteCount, rows }
  })

  const [run] = await db
    .select()
    .from(crawlRuns)
    .where(ne(crawlRuns.status, 'paused'))
    .orderBy(desc(crawlRuns.startedAt), desc(crawlRuns.id))
    .limit(1)

  return {
    tab,
    newToday: groups.reduce((n, g) => n + g.newCount, 0),
    groups,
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
  const tab = (['today', 'favorites', 'before'] as const).find((t) => inTab(c, t, dayStart))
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
