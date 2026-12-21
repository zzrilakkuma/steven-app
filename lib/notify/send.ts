import type { Db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'
import { markNotified } from '@/lib/crawl/runCrawl'
import { deliver, type SendFn } from '@/lib/push/deliver'
import type { NotifyEvent, PushMessage } from '@/lib/notify/plan'

const MAX_BODY = 400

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
      const r = await deliver(db, s, payload, send, now)
      if (r === 'ok') delivered = true
      else if (r === 'gone') dead.add(s.id)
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
