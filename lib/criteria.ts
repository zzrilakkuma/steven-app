import type { ListItem, ListingDetail } from '@/lib/591/types'

export type Verdict = { ok: true } | { ok: false; reason: string }

export const PRICE_MAX = 18_000
export const AREA_MIN = 10
/** 套房沒有隔間，坪數要大一點。 */
export const SUITE_AREA_MIN = 12
/** 沒電梯最多爬到幾樓。 */
export const WALKUP_FLOOR_MAX = 3
export const STATION_RADIUS_M = 800
/** 整層住家每坪租金低於這個數，幾乎都是用整層坪數刊登的分租房間（40坪 9,000 元）。 */
export const WHOLE_RENT_PER_PING_MIN = 400

export type Station = { name: string; lat: number; lng: number }
/** Steven 在南港、女友在汐止上班：沿台鐵松山－南港－汐科－汐止，加上南港區的捷運站，
 *  和內湖靠南港的東湖、葫洲。座標來源：OpenStreetMap Nominatim，2026-12-16、17。 */
export const STATIONS: readonly Station[] = [
  { name: '松山車站', lat: 25.0492, lng: 121.5795 },
  { name: '南港車站', lat: 25.0529, lng: 121.607 },
  { name: '汐科站', lat: 25.0636, lng: 121.6515 },
  { name: '汐止站', lat: 25.0674, lng: 121.6607 },
  { name: '捷運後山埤站', lat: 25.0449, lng: 121.5824 },
  { name: '捷運昆陽站', lat: 25.0505, lng: 121.5933 },
  { name: '捷運南港展覽館站', lat: 25.055, lng: 121.6175 },
  { name: '捷運南港軟體園區站', lat: 25.06, lng: 121.616 },
  { name: '捷運東湖站', lat: 25.0671, lng: 121.6116 },
  { name: '捷運葫洲站', lat: 25.0727, lng: 121.6071 },
]
export const TAIPEI_SECTIONS = [4, 7, 10, 11]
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

export function nearestStation(at: { lat: number; lng: number }): { name: string; meters: number } {
  return STATIONS.map((s) => ({ name: s.name, meters: distanceMeters(s, at) })).reduce((a, b) => (b.meters < a.meters ? b : a))
}

export const overBudget = (item: Pick<ListItem, 'price' | 'extraFee'>): boolean =>
  (item.price ?? 0) + (item.extraFee ?? 0) > PRICE_MAX

export const isRooftop = (floorText: string): boolean => /^頂(樓|層)加蓋/.test(floorText)

// 標題裡的字樣。前面是「非、不、可…」的不算：「非頂加」「可合租」都不是要擋的。
const ROOFTOP_TITLE = /(?<!非|不是|無)(?:頂加|頂佳|頂家|頂樓加蓋|頂層加蓋)/
const SHARED_TITLE = /(?<!非|不|可|免|無)(?:分租|合租|雅房|共居)/
const TAKEN_TITLE = /已經?(?:出租|租出|租掉|收定|收訂|下定|下訂)|暫停帶看|暫不帶看/

/** 進門要爬到幾樓；「1F~2F」看最低那層，整棟和地下室算 1 樓。看不出來回 null。
 *  「B3~5F」是刊登者亂填（實際是 5 樓無電梯），看最高那層。 */
export function entryFloor(floorText: string): number | null {
  const odd = /^B\d+~(\d+)F/.exec(floorText)
  if (odd) return Number(odd[1])
  if (/^(?:整棟|B\d)/.test(floorText)) return 1
  const m = /^(\d+)F/.exec(floorText)
  return m ? Number(m[1]) : null
}

function layoutVerdict(text: string): Verdict {
  const m = /(\d+)房(\d+)廳/.exec(text)
  if (!m) return no('格局看不出房數')
  const rooms = Number(m[1])
  const halls = Number(m[2])
  if (rooms === 1) return halls === 1 ? OK : no('格局不是一房一廳')
  if (rooms >= 2) return OK
  return no('格局看不出房數')
}

/** 整層住家看格局；獨立套房在 591 上沒有格局，只看坪數。 */
function kindVerdict(item: ListItem): Verdict {
  if (item.kind === 'whole') return layoutVerdict(item.layoutText)
  return item.kind === 'suite' ? OK : no('不是整層住家或獨立套房')
}

export function listStage(item: ListItem): Verdict {
  const kind = kindVerdict(item)
  if (!kind.ok) return kind
  if (TAKEN_TITLE.test(item.title)) return no('標題寫已租出或暫停帶看')
  if (SHARED_TITLE.test(item.title)) return no('標題寫分租')
  if (isRooftop(item.floorText) || ROOFTOP_TITLE.test(item.title)) return no('頂樓加蓋')
  if (item.price === null) return no('看不出租金')
  if (overBudget(item)) return no('租金加管理費超過 18,000')
  if (item.areaPing === null) return no('看不出坪數')
  if (item.areaPing < AREA_MIN) return no('不到 10 坪')
  if (item.kind === 'suite' && item.areaPing < SUITE_AREA_MIN) return no('套房不到 12 坪')
  if (item.kind === 'whole' && item.price / item.areaPing < WHOLE_RENT_PER_PING_MIN) return no('租金低得像分租')
  if (!TAIPEI_SECTIONS.includes(item.sectionId) && item.sectionId !== XIZHI_SECTION)
    return no('不在指定地區')
  return OK
}

export function detailStage(item: ListItem, d: ListingDetail): Verdict {
  if (d.lat === null || d.lng === null) return no('沒有座標')
  if (nearestStation({ lat: d.lat, lng: d.lng }).meters > STATION_RADIUS_M) return no('離車站超過 800 公尺')
  if (d.elevator !== 'yes' && !item.tags.includes('有電梯')) {
    const floor = entryFloor(item.floorText)
    if (floor === null) return no('沒有電梯，樓層不明')
    if (floor > WALKUP_FLOOR_MAX) return no(d.elevator === 'no' ? '沒有電梯，超過 3 樓' : '電梯不明，超過 3 樓')
  }
  if (d.outsideWindow === 'none') return no('沒有對外窗')
  if (d.genderRestriction === 'female') return no('限女')
  if (d.genderRestriction === 'male') return no('限男')
  return OK
}
