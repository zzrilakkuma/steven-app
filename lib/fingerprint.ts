import { distanceMeters } from '@/lib/criteria'
import type { ListItem } from '@/lib/591/types'

const SAME_PLACE_METERS = 30

export function normalizeAddress(raw: string): string {
  const s = raw
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[\s|]/g, '')
  const lane = s.indexOf('巷')
  if (lane >= 0) return s.slice(0, lane + 1)
  let end = 0
  for (const mark of ['段', '路', '街', '大道']) {
    const at = s.lastIndexOf(mark)
    if (at >= 0) end = Math.max(end, at + mark.length)
  }
  return end > 0 ? s.slice(0, end) : s
}

export function fingerprint(
  i: Pick<ListItem, 'sectionId' | 'address' | 'floorText' | 'areaPing' | 'layoutText'>,
): string {
  const area = i.areaPing == null ? '' : String(Math.round(i.areaPing * 2) / 2)
  const floor = i.floorText.replace(/\s/g, '')
  const layout = i.layoutText.replace(/\s/g, '')
  return [i.sectionId, normalizeAddress(i.address), floor, area, layout].join('|')
}

type Located = { fp: string; lat: number | null; lng: number | null }

const ADDRESS_MARK = /[巷路街段]|大道/

// 寧可少合併：任一指紋欄位為空、地址只有區名、或任一邊沒座標，一律不合併。
export function samePlace(a: Located, b: Located): boolean {
  if (a.fp !== b.fp) return false
  const parts = a.fp.split('|')
  if (parts.length !== 5 || parts.some((p) => p === '')) return false
  if (!ADDRESS_MARK.test(parts[1])) return false
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return false
  return distanceMeters({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) <= SAME_PLACE_METERS
}
