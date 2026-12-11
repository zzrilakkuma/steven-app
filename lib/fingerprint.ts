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

// 寧可少合併：地址正規化後為空時絕不合併。
export function samePlace(a: Located, b: Located): boolean {
  if (a.fp !== b.fp) return false
  if (a.fp.split('|')[1] === '') return false
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return true
  return distanceMeters({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) <= SAME_PLACE_METERS
}
