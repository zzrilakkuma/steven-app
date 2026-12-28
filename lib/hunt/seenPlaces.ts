import { inArray } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { places, seenPlaces } from '@/db/schema'

export async function getSeenPlaceIds(db: Db): Promise<number[]> {
  const rows = await db.select({ placeId: seenPlaces.placeId }).from(seenPlaces)
  return rows.map((r) => r.placeId)
}

/** 重送幾次都一樣（留第一次的時間）；已經不存在的 place 跳過，不讓一個舊 id 卡住整批。 */
export async function addSeenPlaces(db: Db, placeIds: number[], now: Date): Promise<void> {
  const found = await db.select({ id: places.id }).from(places).where(inArray(places.id, placeIds))
  if (found.length === 0) return
  await db
    .insert(seenPlaces)
    .values(found.map((p) => ({ placeId: p.id, seenAt: now })))
    .onConflictDoNothing()
}
