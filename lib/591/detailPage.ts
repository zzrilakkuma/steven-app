import { parseNuxtPayload } from './nuxtPayload'
import { ParseError, type ListingDetail } from './types'

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

// 591 沒有確定的下架頁樣式（fixture 是手寫猜的），所以多收幾種說法。
const GONE_PATTERN = /不存在|已下架|已關閉|找不到|已被刪除|已刪除/

const EMPTY: ListingDetail = {
  lat: null, lng: null, elevator: 'unknown', genderRestriction: 'unknown',
  photoUrls: [], nearestMetro: null, gone: false,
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
  if (m?.[1] === '有') return 'yes'
  if (m?.[1] === '無') return 'no'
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
function parseGender(detail: Obj): ListingDetail['genderRestriction'] {
  const service = isObj(detail.service) ? detail.service : null
  const desc = service && Array.isArray(service.descData) ? service.descData : []
  const text = [
    typeof detail.title === 'string' ? detail.title : '',
    ...desc.map((d) => (isObj(d) ? `${d.label ?? ''}${d.value ?? ''}` : '')),
  ].join(' ')
  if (/男女皆可|男女不限|不限性別/.test(text)) return 'none'
  if (/限女|僅限女|女生|女性/.test(text) && !/限男/.test(text)) return 'female'
  if (/限男|僅限男|男生|男性/.test(text) && !/限女/.test(text)) return 'male'
  return 'unknown'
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
    if (GONE_PATTERN.test(html)) return { ...EMPTY, gone: true }
    throw new ParseError('詳細頁沒有 __NUXT__ 資料，也不像下架頁')
  }
  const payload = parseNuxtPayload(html)
  const detail = findDetail(payload)
  if (!detail) {
    if (GONE_PATTERN.test(html)) return { ...EMPTY, gone: true }
    throw new ParseError('詳細頁缺少 positionRound 詳細資料結構')
  }
  const position = detail.positionRound as Obj
  return {
    lat: parseCoord(position.lat),
    lng: parseCoord(position.lng),
    elevator: parseElevator(html, detail),
    genderRestriction: parseGender(detail),
    photoUrls: findPhotos(payload),
    nearestMetro: parseNearestMetro(position),
    gone: false,
  }
}
