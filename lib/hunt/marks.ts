import { eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { listingMarks } from '@/db/schema'
import type { MarkStatus } from './view'
import { NOTE_MAX } from './limits'

export type Mark = { status: MarkStatus; stars: number | null; note: string | null }

export const EMPTY_MARK: Mark = { status: 'none', stars: null, note: null }
export { NOTE_MAX }

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Fields = Partial<Mark>

/** 讀出改之前的 mark（鎖住該列），再 upsert 指定欄位。 */
async function write(db: Db, placeId: number, fields: Fields, now: Date): Promise<Mark> {
  return db.transaction(async (tx: Tx) => {
    const [row] = await tx
      .select({ status: listingMarks.status, stars: listingMarks.stars, note: listingMarks.note })
      .from(listingMarks)
      .where(eq(listingMarks.placeId, placeId))
      .for('update')
    const prev: Mark = row ? { status: row.status as MarkStatus, stars: row.stars, note: row.note } : { ...EMPTY_MARK }
    await tx
      .insert(listingMarks)
      .values({ placeId, ...fields, updatedAt: now })
      .onConflictDoUpdate({ target: listingMarks.placeId, set: { ...fields, updatedAt: now } })
    return prev
  })
}

export function setStatus(db: Db, placeId: number, status: MarkStatus, now: Date): Promise<Mark> {
  return write(db, placeId, { status }, now)
}

/** 打星就是收藏；stars 為 null 只清星，不動 status。 */
export async function setStars(db: Db, placeId: number, stars: number | null, now: Date): Promise<Mark> {
  if (stars !== null && !(Number.isInteger(stars) && stars >= 1 && stars <= 5)) {
    throw new Error('stars must be an integer 1–5 or null')
  }
  return write(db, placeId, stars === null ? { stars: null } : { stars, status: 'favorite' }, now)
}

export async function setNote(db: Db, placeId: number, note: string, now: Date): Promise<Mark> {
  const trimmed = note.trim()
  if ([...trimmed].length > NOTE_MAX) throw new Error(`note longer than ${NOTE_MAX} characters`)
  return write(db, placeId, { note: trimmed === '' ? null : trimmed }, now)
}

/** 一次交易把三個欄位都放回去；回傳還原前的 mark。 */
export function restoreMark(db: Db, placeId: number, mark: Mark, now: Date): Promise<Mark> {
  return write(db, placeId, { status: mark.status, stars: mark.stars, note: mark.note }, now)
}
