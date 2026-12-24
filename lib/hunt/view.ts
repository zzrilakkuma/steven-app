import type { listings, listingMarks } from '@/db/schema'
import { NANGANG_STATION, PRICE_MAX, metersToStation, overBudget, walkMinutes } from '@/lib/criteria'
import { SECTION_NAMES } from '@/lib/591/search'
import { huntDayStart } from '@/lib/time'

export type ListingRow = typeof listings.$inferSelect
export type MarkRow = typeof listingMarks.$inferSelect

export type HuntTab = 'all' | 'favorites'
/** 找房頂端的三段切換：兩個清單分頁，加上把「全部」畫在地圖上的那一頁。 */
export type HuntScreen = HuntTab | 'map'
export type MarkStatus = 'none' | 'favorite' | 'dismissed'
export type RowTag = '新' | '2房' | '已下架' | '重新刊登' | '已超過條件' | '降價後符合' | '可開伙' | '對外窗要問' | '位置要查' | '仲介'
export type ListingRowView = {
  listingId: number
  placeId: number
  sourceId: string
  title: string
  url: string
  photo: string | null
  priceText: string
  /** 租金＋額外費用；沒有租金時是 ''。比較頁「加起來」用。 */
  totalText: string
  elevator: boolean | null
  areaText: string
  floorText: string
  layoutText: string
  sectionName: string
  whereText: string | null
  /** 591 給的座標；沒給的是 null（列上標「位置要查」）。 */
  at: { lat: number; lng: number } | null
  posterText: string
  tags: RowTag[]
  /** 哪一天找到的：「12/18」，不是今年的加年份「2025/12/18」，台灣時間；還沒到手的是 null。 */
  foundText: string | null
  overBudget: boolean
  status: MarkStatus
  stars: number | null
  note: string | null
}

function whereText(l: ListingRow): string | null {
  if (l.lat !== null && l.lng !== null) {
    const m = metersToStation({ lat: l.lat, lng: l.lng })
    return `離${NANGANG_STATION.name} ${m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(1)} 公里`}`
  }
  if (l.metroName) {
    let name = l.metroName
    if (!name.endsWith('站')) name += '站'
    if (!name.startsWith('捷運')) name = `捷運${name}`
    return l.metroMeters === null ? name : `${name} 步行 ${walkMinutes(l.metroMeters)} 分`
  }
  return null
}

/** 這間「到 Steven 手上」的時間：符合的時間，或推播送出的時間，取較晚的。
 *  夜間符合的物件 08:00 才整合推播，要算在推播那個找房日，點開通知才看得到。 */
export function arrivedAt(l: Pick<ListingRow, 'matchedAt' | 'notifiedAt'>): Date | null {
  if (!l.matchedAt) return null
  return l.notifiedAt && l.notifiedAt > l.matchedAt ? l.notifiedAt : l.matchedAt
}

function foundText(at: Date | null, now: Date): string | null {
  if (!at) return null
  const t = new Date(at.getTime() + TZ_OFFSET_MS)
  const md = `${t.getUTCMonth() + 1}/${t.getUTCDate()}`
  const thisYear = new Date(now.getTime() + TZ_OFFSET_MS).getUTCFullYear()
  return t.getUTCFullYear() === thisYear ? md : `${t.getUTCFullYear()}/${md}`
}

function rowTags(l: ListingRow, dayStart: Date, isRepost: boolean): RowTag[] {
  const tags: RowTag[] = []
  const arrived = arrivedAt(l)
  if (arrived && arrived >= dayStart && !isRepost) tags.push('新')
  if (l.rematchNotifiedAt && l.rematchNotifiedAt >= dayStart) tags.push('降價後符合')
  if (isRepost) tags.push('重新刊登')
  if (l.delistedAt) tags.push('已下架')
  if (l.outOfCriteria) tags.push('已超過條件')
  const rooms = Number(/(\d+)房/.exec(l.layoutText ?? '')?.[1] ?? 0)
  if (rooms >= 2) tags.push('2房')
  if (l.tags?.includes('可開伙')) tags.push('可開伙')
  if (l.outsideWindow === 'unknown') tags.push('對外窗要問')
  if (l.matched && l.lat === null) tags.push('位置要查')
  if (l.posterRole === 'agent') tags.push('仲介')
  return tags
}

export function toRowView(
  l: ListingRow,
  mark: MarkRow | null,
  ctx: { now: Date; isRepost: boolean },
): ListingRowView {
  return {
    listingId: l.id,
    placeId: l.placeId ?? 0,
    sourceId: l.sourceId,
    title: l.title ?? '',
    url: l.url ?? '',
    photo: l.photoUrls?.[0] ?? null,
    priceText: l.price === null ? '' : l.price.toLocaleString('en-US'),
    totalText: l.price === null ? '' : ((l.price) + (l.extraFee ?? 0)).toLocaleString('en-US'),
    elevator: l.elevator,
    areaText: l.areaPing === null ? '' : `${Number(l.areaPing)}坪`,
    floorText: l.floorText ?? '',
    // 套房在 591 上沒有格局，照 591 的類型名稱寫
    layoutText: l.layoutText || (l.kind === 'suite' ? '獨立套房' : ''),
    sectionName: (SECTION_NAMES[l.sectionId ?? 0] ?? '').replace(/區$/, ''),
    whereText: whereText(l),
    at: l.lat === null || l.lng === null ? null : { lat: l.lat, lng: l.lng },
    posterText: l.posterRole === 'agent' ? '仲介・可能有服務費' : l.posterRole === 'owner' ? '屋主' : '',
    tags: rowTags(l, huntDayStart(ctx.now), ctx.isRepost),
    foundText: foundText(arrivedAt(l), ctx.now),
    overBudget: overBudget(l),
    status: (mark?.status as MarkStatus | undefined) ?? 'none',
    stars: mark?.stars ?? null,
    note: mark?.note ?? null,
  }
}

export const OVER_BUDGET_TEXT = `加起來超過 ${PRICE_MAX.toLocaleString('en-US')}`

const TZ_OFFSET_MS = 8 * 3600_000 // 台灣無日光節約時間

/** 降價紀錄一行：「17,800 → 17,200（-3.4%）・12/09」，日期是台灣時間。 */
export function priceDropText(d: { from: number; to: number; at: Date }): string {
  const pct = (((d.to - d.from) / d.from) * 100).toFixed(1)
  const t = new Date(d.at.getTime() + TZ_OFFSET_MS)
  const md = `${String(t.getUTCMonth() + 1).padStart(2, '0')}/${String(t.getUTCDate()).padStart(2, '0')}`
  return `${d.from.toLocaleString('en-US')} → ${d.to.toLocaleString('en-US')}（${pct}%）・${md}`
}
