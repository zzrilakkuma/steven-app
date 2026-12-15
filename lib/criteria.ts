import type { ListItem, ListingDetail } from '@/lib/591/types'

export type Verdict = { ok: true } | { ok: false; reason: string }

export const PRICE_MAX = 18_000
export const AREA_MIN = 10
// 汐科站，來源：OpenStreetMap Nominatim「汐科車站」(way 1576463685) 2026-12-11
export const XIKE_STATION = { lat: 25.0636, lng: 121.6515 }
export const XIZHI_RADIUS_M = 1_200
export const TAIPEI_SECTIONS = [4, 7, 11]
export const XIZHI_SECTION = 27

const OK: Verdict = { ok: true }
const no = (reason: string): Verdict => ({ ok: false, reason })

export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export const walkMinutes = (meters: number): number => Math.ceil(meters / 80)

export const overBudget = (item: Pick<ListItem, 'price' | 'extraFee'>): boolean =>
  (item.price ?? 0) + (item.extraFee ?? 0) > PRICE_MAX

export const isRooftop = (floorText: string): boolean => /^頂(樓|層)加蓋/.test(floorText)

function layoutVerdict(text: string): Verdict {
  const m = /(\d+)房(\d+)廳/.exec(text)
  if (!m) return no('格局看不出房數')
  const rooms = Number(m[1])
  const halls = Number(m[2])
  if (rooms === 1) return halls === 1 ? OK : no('格局不是一房一廳')
  if (rooms >= 2) return OK
  return no('格局看不出房數')
}

/** 整層住家看格局；獨立套房沒有格局，改看能不能開伙。 */
function kindVerdict(item: ListItem): Verdict {
  if (item.kind === 'whole') return layoutVerdict(item.layoutText)
  if (item.kind === 'suite') return item.tags.includes('可開伙') ? OK : no('套房不能開伙')
  return no('不是整層住家或獨立套房')
}

export function listStage(item: ListItem): Verdict {
  const kind = kindVerdict(item)
  if (!kind.ok) return kind
  if (item.price === null) return no('看不出租金')
  if (item.price > PRICE_MAX) return no('租金超過 18,000')
  if (item.areaPing === null) return no('看不出坪數')
  if (item.areaPing < AREA_MIN) return no('不到 10 坪')
  if (!TAIPEI_SECTIONS.includes(item.sectionId) && item.sectionId !== XIZHI_SECTION)
    return no('不在指定地區')
  return OK
}

export function detailStage(item: ListItem, d: ListingDetail): Verdict {
  if (item.sectionId === XIZHI_SECTION) {
    if (d.lat === null || d.lng === null) return no('汐止物件沒有座標')
    if (distanceMeters(XIKE_STATION, { lat: d.lat, lng: d.lng }) > XIZHI_RADIUS_M)
      return no('離汐科站超過 1.2 公里')
  }
  if (isRooftop(item.floorText)) {
    if (d.elevator === 'no') return no('頂加沒有電梯')
    if (d.elevator === 'unknown') return no('頂加電梯不明')
  }
  if (d.genderRestriction === 'female') return no('限女')
  if (d.genderRestriction === 'male') return no('限男')
  return OK
}
