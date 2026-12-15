import { parseNuxtPayload } from './nuxtPayload'
import { ParseError, type ListItem, type ListingKind } from './types'

export { ParseError }

type Raw = Record<string, unknown>

export function parsePrice(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim()
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null
  const n = Number(cleaned)
  return n > 0 ? n : null
}

function findRentList(node: unknown, depth = 0): Raw | null {
  if (!node || typeof node !== 'object' || depth > 6) return null
  const obj = node as Raw
  for (const [key, value] of Object.entries(obj)) {
    if (key.includes('rent-list') && value && typeof value === 'object' && 'dataList' in value) {
      return value as Raw
    }
  }
  for (const value of Object.values(obj)) {
    const found = findRentList(value, depth + 1)
    if (found) return found
  }
  return null
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(str(v))
  return Number.isFinite(n) ? n : null
}

function posterRole(roleName: string): ListItem['posterRole'] {
  if (roleName.startsWith('屋主')) return 'owner'
  if (roleName.includes('仲介')) return 'agent'
  return 'other'
}

const KINDS: Record<string, ListingKind> = { 1: 'whole', 2: 'suite' }

function surrounding(raw: unknown): ListItem['surrounding'] {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Raw
  const type = str(s.type)
  const kind = type.startsWith('metro') ? 'metro' : type.startsWith('bus') ? 'bus' : null
  const name = str(s.desc).replace(/^距/, '') || null
  const m = str(s.distance).replace(/,/g, '').match(/[\d.]+/)
  return { kind, name: kind ? name : null, meters: kind && m ? Number(m[0]) : null }
}

function toItem(r: Raw, index: number): ListItem {
  const missing = (field: string): never => {
    throw new ParseError(`列表第 ${index} 筆缺少必要欄位：${field}`)
  }
  const sourceId = str(r.id)
  if (!/^\d+$/.test(sourceId)) missing('id')
  if (typeof r.price !== 'string') missing('price')
  const priceText = r.price as string
  const regionId = num(r.regionid) ?? missing('regionid')
  const sectionId = num(r.sectionid) ?? missing('sectionid')
  const extra = str(r.extra_fee_text)
  const contain = str(r.price_contain_text)
  const role = str(r.role_name)
  return {
    sourceId,
    title: str(r.title),
    url: str(r.url) || `https://rent.591.com.tw/${sourceId}`,
    price: parsePrice(priceText),
    priceText,
    priceContainText: contain || null,
    extraFee: num(r.extra_fee) || null,
    extraFeeText: extra || null,
    floorText: str(r.floor_name),
    areaPing: num(r.area) ?? num(str(r.area_name).match(/[\d.]+/)?.[0]),
    layoutText: str(r.layoutStr),
    kind: KINDS[str(r.kind)] ?? 'other',
    address: str(r.address),
    regionId,
    sectionId,
    posterRole: posterRole(role),
    posterText: role,
    tags: Array.isArray(r.tags) ? r.tags.map(str) : [],
    photoUrls: Array.isArray(r.photoList) ? r.photoList.map(str) : [],
    surrounding: surrounding(r.surrounding),
  }
}

export function parseListPage(html: string): { total: number; items: ListItem[] } {
  const rentList = findRentList(parseNuxtPayload(html))
  if (!rentList) throw new ParseError('找不到 rent-list 列表資料')
  if (!Array.isArray(rentList.dataList)) throw new ParseError('rent-list.dataList 不是陣列')
  // 置頂列有兩種：跟一般列同形的，和只有二十來個欄位的廣告卡（沒有 regionid/sectionid）。
  // 廣告卡判斷不了地區，而且同一間也會出現在 dataList，所以跳過；dataList 缺欄位照樣丟錯。
  const top = (Array.isArray(rentList.topDataList) ? rentList.topDataList : []).filter(
    (row) => row && typeof row === 'object' && 'regionid' in row && 'sectionid' in row,
  )
  const rawTotal = rentList.total
  const total =
    typeof rawTotal === 'number' ? rawTotal
      : typeof rawTotal === 'string' && /^\s*\d+\s*$/.test(rawTotal) ? Number(rawTotal)
      : NaN
  if (!Number.isFinite(total)) {
    throw new ParseError('rent-list.total 缺少或不是數字')
  }
  const seen = new Set<string>()
  const items: ListItem[] = []
  ;[...top, ...rentList.dataList].forEach((row, index) => {
    if (!row || typeof row !== 'object') throw new ParseError(`列表第 ${index} 筆不是物件`)
    const item = toItem(row as Raw, index)
    if (seen.has(item.sourceId)) return
    seen.add(item.sourceId)
    items.push(item)
  })
  return { total, items }
}
