import { parseNuxtPayload } from './nuxtPayload'
import { ParseError, type ListingDetail } from './types'

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

// 591 沒有確定的下架頁樣式（fixture 是手寫猜的），所以多收幾種說法。
const GONE_PATTERN = /不存在|已下架|已關閉|找不到|已被刪除|已刪除/

const emptyDetail = (gone: boolean): ListingDetail => ({
  lat: null, lng: null, elevator: 'unknown', genderRestriction: 'unknown', outsideWindow: 'unknown',
  photoUrls: [], nearestMetro: null, gone,
})

const stripInvisible = (html: string) =>
  html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')

/** 去掉 script/style/註解後的可見文字。 */
export function visibleText(html: string): string {
  return stripInvisible(html).replace(/<[^>]+>/g, ' ')
}

/** 有 __NUXT__ 但沒詳細資料時，只信 <title>、<h1>、error 區塊裡的下架字樣。 */
function errorAreaText(html: string): string {
  const clean = stripInvisible(html)
  const parts = [
    ...clean.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/gi),
    ...clean.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi),
    ...clean.matchAll(/<(?:div|section|main)[^>]*class="[^"]*error[^"]*"[^>]*>([\s\S]*?)<\/(?:div|section|main)>/gi),
  ]
  return parts.map((m) => m[1].replace(/<[^>]+>/g, ' ')).join(' ')
}

/** payload.data 底下每個 key 是一支 API 的回應；詳細資料是 data.positionRound 存在的那支。 */
function findDetail(payload: unknown): Obj | null {
  const data = isObj(payload) ? payload.data : null
  if (!isObj(data)) return null
  for (const entry of Object.values(data)) {
    const d = isObj(entry) ? entry.data : null
    if (isObj(d) && isObj(d.positionRound)) return d
  }
  return null
}

/** 相簿那支 API：data.items[].photo。 */
function findPhotos(payload: unknown): string[] {
  const data = isObj(payload) ? payload.data : null
  if (!isObj(data)) return []
  const urls: string[] = []
  for (const entry of Object.values(data)) {
    const items = isObj(entry) && isObj(entry.data) ? entry.data.items : null
    if (!Array.isArray(items)) continue
    for (const it of items) {
      if (isObj(it) && typeof it.photo === 'string' && it.photo.startsWith('http')) urls.push(it.photo)
    }
  }
  return [...new Set(urls)]
}

function parseCoord(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isFinite(n) && n !== 0 ? n : null
}

function parseElevator(html: string, detail: Obj): ListingDetail['elevator'] {
  const m = html.match(/>電梯<\/span>\s*<span[^>]*>(?:<!---->)?\s*<span[^>]*>\s*([^<\s]+)/)
  if (m) return m[1] === '有' ? 'yes' : m[1] === '無' ? 'no' : 'unknown' // 欄位在但值怪：不退回設備清單
  // 頁面沒有欄位時退而看設備清單；active=1 才確定有，active=0 無法分辨「無」與「沒填」
  const service = isObj(detail.service) ? detail.service : null
  const facility = service && Array.isArray(service.facility) ? service.facility : []
  const lift = facility.find((f) => isObj(f) && f.key === 'lift')
  return isObj(lift) && lift.active === 1 ? 'yes' : 'unknown'
}

/**
 * 591 詳細頁沒有獨立的性別欄位。只能從標題（如「…(限女）」）與「租住與設備」的
 * descData（身份要求等）文字判斷；沒有明確字樣一律 unknown。
 */
const NEUTRAL = /不限(?:性別|男女|女|男)|男女(?:皆可|不限|生皆可)/g
const FULLY_NEUTRAL = /不限(?:性別|男女)|男女(?:皆可|不限|生皆可)/ // 「不限女」只否定一邊，不算中立
const FEMALE_ONLY = /(?:僅|限)女(?:生|性)?|女生?限定/
const MALE_ONLY = /(?:僅|限)男(?:生|性)?|男生?限定/

/** 純文字判斷性別限制；只認明確的「限女／僅限女性／女生限定」等字樣。 */
export function parseGenderText(text: string): ListingDetail['genderRestriction'] {
  const neutral = FULLY_NEUTRAL.test(text)
  const rest = text.replace(NEUTRAL, ' ')
  const female = FEMALE_ONLY.test(rest)
  const male = MALE_ONLY.test(rest)
  if (female && male) return 'unknown'
  if (female) return 'female'
  if (male) return 'male'
  return neutral ? 'none' : 'unknown'
}

function parseGender(detail: Obj): ListingDetail['genderRestriction'] {
  const service = isObj(detail.service) ? detail.service : null
  const desc = service && Array.isArray(service.descData) ? service.descData : []
  return parseGenderText(
    [
      typeof detail.title === 'string' ? detail.title : '',
      ...desc.map((d) => (isObj(d) ? `${d.label ?? ''}${d.value ?? ''}` : '')),
    ].join(' '),
  )
}

/** 只講衛浴、廚房有沒有窗的句子不能代表房間，先拿掉。 */
const OTHER_ROOM_WINDOW = /(?:衛浴|浴室|廁所|廚房)[^，。,.；;！!\s]{0,4}窗/g
const NO_WINDOW = /(?:無|沒有?)(?:對外)?窗/
const HAS_WINDOW = /對外窗|落地窗|大窗|採光|陽台/

/** 純文字判斷房間有沒有對外窗；有陽台就一定開得到外面。 */
export function parseWindowText(text: string): ListingDetail['outsideWindow'] {
  const rest = text.replace(OTHER_ROOM_WINDOW, ' ').replace(/(?:無|沒有?)陽台/g, ' ')
  if (NO_WINDOW.test(rest)) return 'none'
  return HAS_WINDOW.test(rest) ? 'stated' : 'unknown'
}

function parseWindow(detail: Obj): ListingDetail['outsideWindow'] {
  const remark = isObj(detail.remark) ? detail.remark.content : detail.remark
  const tags = Array.isArray(detail.tags) ? detail.tags : []
  return parseWindowText(
    [detail.title, remark, ...tags.map((t) => (isObj(t) ? (t.value ?? t.name) : t))]
      .filter((x) => typeof x === 'string')
      .join('。')
      .replace(/<[^>]+>/g, ' '),
  )
}

function parseNearestMetro(position: Obj): ListingDetail['nearestMetro'] {
  const groups = Array.isArray(position.data) ? position.data : []
  let best: { name: string; meters: number } | null = null
  for (const g of groups) {
    const children = isObj(g) && Array.isArray(g.children) ? g.children : []
    for (const c of children) {
      if (!isObj(c) || typeof c.type !== 'string' || !/subway|metro/.test(c.type)) continue
      if (typeof c.name !== 'string' || !c.name || typeof c.distance !== 'number') continue
      if (!best || c.distance < best.meters) best = { name: c.name, meters: c.distance }
    }
  }
  return best
}

export function parseDetailPage(html: string): ListingDetail {
  if (!html.includes('window.__NUXT__=')) {
    if (GONE_PATTERN.test(visibleText(html))) return emptyDetail(true)
    throw new ParseError('詳細頁沒有 __NUXT__ 資料，也不像下架頁')
  }
  const payload = parseNuxtPayload(html)
  const detail = findDetail(payload)
  if (!detail) {
    if (GONE_PATTERN.test(errorAreaText(html))) return emptyDetail(true)
    throw new ParseError('詳細頁缺少 positionRound 詳細資料結構')
  }
  const position = detail.positionRound as Obj
  return {
    lat: parseCoord(position.lat),
    lng: parseCoord(position.lng),
    elevator: parseElevator(html, detail),
    genderRestriction: parseGender(detail),
    outsideWindow: parseWindow(detail),
    photoUrls: findPhotos(payload),
    nearestMetro: parseNearestMetro(position),
    gone: false,
  }
}
