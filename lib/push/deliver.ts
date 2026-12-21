import { eq, sql } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'

export type SendFn = (
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string,
) => Promise<{ statusCode: number }>

export type Delivery = 'ok' | 'gone' | 'failed'

type SubRow = typeof pushSubscriptions.$inferSelect

const statusOf = (e: unknown): number | null =>
  typeof e === 'object' && e !== null && 'statusCode' in e && typeof e.statusCode === 'number' ? e.statusCode : null

/** 送一則給一台並記下結果：成功寫 lastSuccessAt，404/410 刪掉這台，其他失敗 failedCount +1。 */
export async function deliver(db: Db, s: SubRow, payload: string, send: SendFn, now: Date): Promise<Delivery> {
  let code: number
  try {
    code = (await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)).statusCode
  } catch (e) {
    code = statusOf(e) ?? 0
  }
  if (code >= 200 && code < 300) {
    await db.update(pushSubscriptions).set({ lastSuccessAt: now }).where(eq(pushSubscriptions.id, s.id))
    return 'ok'
  }
  if (code === 404 || code === 410) {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id))
    return 'gone'
  }
  await db
    .update(pushSubscriptions)
    .set({ failedCount: sql`${pushSubscriptions.failedCount} + 1` })
    .where(eq(pushSubscriptions.id, s.id))
  return 'failed'
}
