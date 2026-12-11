import { eq, sql } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'
import { markNotified } from '@/lib/crawl/runCrawl'
import type { NotifyEvent, PushMessage } from '@/lib/notify/plan'

export type SendFn = (
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  payload: string,
) => Promise<{ statusCode: number }>

const MAX_BODY = 400

const statusOf = (e: unknown): number | null =>
  typeof e === 'object' && e !== null && 'statusCode' in e && typeof e.statusCode === 'number' ? e.statusCode : null

/** 每則送給所有 subscription；任一台成功才 markNotified。沒有 subscription 時不動（等訂閱後補送）。 */
export async function sendPushes(
  db: Db,
  pushes: PushMessage[],
  send: SendFn,
  now: Date,
): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  const subs = await db.select().from(pushSubscriptions)
  const dead = new Set<number>()
  for (const push of pushes) {
    const payload = JSON.stringify({ title: push.title, body: push.body.slice(0, MAX_BODY), url: push.url })
    let delivered = false
    for (const s of subs) {
      if (dead.has(s.id)) continue
      let code: number
      try {
        code = (await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)).statusCode
      } catch (e) {
        code = statusOf(e) ?? 0
      }
      if (code >= 200 && code < 300) {
        delivered = true
        await db.update(pushSubscriptions).set({ lastSuccessAt: now }).where(eq(pushSubscriptions.id, s.id))
      } else if (code === 404 || code === 410) {
        dead.add(s.id)
        await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id))
      } else {
        await db
          .update(pushSubscriptions)
          .set({ failedCount: sql`${pushSubscriptions.failedCount} + 1` })
          .where(eq(pushSubscriptions.id, s.id))
      }
    }
    if (delivered) {
      sent++
      const byKind = new Map<NotifyEvent['kind'], number[]>()
      for (const { listingId, kind } of push.items) byKind.set(kind, [...(byKind.get(kind) ?? []), listingId])
      for (const [kind, ids] of byKind) await markNotified(db, ids, kind, now)
    } else if (subs.length > 0) {
      failed++
    }
  }
  return { sent, failed }
}
