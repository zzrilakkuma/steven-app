import type { ListingRowView } from './view'

export type LatLng = { lat: number; lng: number }

/** 地圖上的一個位置：591 給的座標常常只到同一棟，同一個位置的物件合成一個點。 */
export type Spot = { key: string; at: LatLng; rows: ListingRowView[] }

/** 點的樣子。同一個位置有好幾間時，只要有一間沒看過就算沒看過。 */
export type DotKind = 'unseen' | 'favorite' | 'seen'

/** 地圖只放現在符合條件的：不要的、已下架的、已超過條件的都留在清單。 */
const onMap = (r: ListingRowView) =>
  r.status !== 'dismissed' && !r.tags.includes('已下架') && !r.tags.includes('已超過條件')

// 小數 4 位約 11 公尺：同一棟、同一個門口
const keyOf = (at: LatLng) => `${at.lat.toFixed(4)},${at.lng.toFixed(4)}`

/** unplaced：符合條件但 591 沒給座標的間數，畫面上要說一聲，不能靜靜漏掉。 */
export function toSpots(rows: ListingRowView[]): { spots: Spot[]; unplaced: number } {
  const spots = new Map<string, Spot>()
  let unplaced = 0
  for (const r of rows.filter(onMap)) {
    if (!r.at) {
      unplaced += 1
      continue
    }
    const key = keyOf(r.at)
    const spot = spots.get(key)
    if (spot) spot.rows.push(r)
    else spots.set(key, { key, at: r.at, rows: [r] })
  }
  return { spots: [...spots.values()], unplaced }
}

export function dotKind(rows: ListingRowView[], seen: ReadonlySet<number>): DotKind {
  if (rows.some((r) => r.status !== 'favorite' && !seen.has(r.placeId))) return 'unseen'
  return rows.some((r) => r.status === 'favorite') ? 'favorite' : 'seen'
}

export type Point = { x: number; y: number }

/** 點得到的範圍（48）比點大，相近的點會互相蓋住：取離手指最近的那個，太遠就是點在空地。 */
export function nearest<T extends { point: Point }>(items: T[], tap: Point, within: number): T | null {
  let best: T | null = null
  let bestDistance = within
  for (const item of items) {
    const distance = Math.hypot(item.point.x - tap.x, item.point.y - tap.y)
    if (distance > bestDistance) continue
    best = item
    bestDistance = distance
  }
  return best
}
