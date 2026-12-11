import { parseNuxtPayload } from './nuxtPayload'
import { ParseError, type ListItem } from './types'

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

function surrounding(raw: unknown): ListItem['surrounding'] {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Raw
  const type = str(s.type)
  const kind = type.startsWith('metro') ? 'metro' : type.startsWith('bus') ? 'bus' : null
  const name = str(s.desc).replace(/^距/, '') || null
  const m = str(s.distance).replace(/,/g, '').match(/[\d.]+/)
  return { kind, name: kind ? name : null, meters: kind && m ? Number(m[0]) : null }
}

function toItem(r: Raw): ListItem | null {
  const sourceId = str(r.id)
  if (!/^\d+$/.test(sourceId)) return null
  const priceText = str(r.price)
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
    address: str(r.address),
    regionId: num(r.regionid) ?? 0,
    sectionId: num(r.sectionid) ?? 0,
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
  const rows = [rentList.topDataList, rentList.dataList]
    .flatMap((l) => (Array.isArray(l) ? l : []))
    .filter((r): r is Raw => !!r && typeof r === 'object')
  const seen = new Set<string>()
  const items: ListItem[] = []
  for (const row of rows) {
    const item = toItem(row)
    if (!item || seen.has(item.sourceId)) continue
    seen.add(item.sourceId)
    items.push(item)
  }
  return { total: num(rentList.total) ?? items.length, items }
}
