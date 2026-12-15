import { eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'

export type PushSub = { endpoint: string; keys: { p256dh: string; auth: string } }

const ENDPOINT_MAX = 2048
const KEY_MAX = 256
const DEVICE_MAX = 64

const nonEmpty = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

/** 從瀏覽器 PushSubscription.toJSON() 取出要存的三個欄位；不合格就 throw。 */
export function parseSubscription(input: unknown): PushSub {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error('subscription must be an object')
  const { endpoint, keys } = input as Record<string, unknown>
  if (!nonEmpty(endpoint, ENDPOINT_MAX) || !endpoint.startsWith('https://')) throw new Error('endpoint must be https')
  if (typeof keys !== 'object' || keys === null) throw new Error('keys missing')
  const { p256dh, auth } = keys as Record<string, unknown>
  if (!nonEmpty(p256dh, KEY_MAX) || !nonEmpty(auth, KEY_MAX)) throw new Error('keys must be non-empty strings')
  return { endpoint, keys: { p256dh, auth } }
}

/** 依 endpoint upsert；重新訂閱的同一台把 failedCount 歸零。 */
export async function saveSubscription(db: Db, sub: PushSub, deviceName: string | null, now: Date): Promise<void> {
  const device = deviceName ? deviceName.slice(0, DEVICE_MAX) : null
  await db
    .insert(pushSubscriptions)
    .values({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, deviceName: device, createdAt: now })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { p256dh: sub.keys.p256dh, auth: sub.keys.auth, deviceName: device, failedCount: 0 },
    })
}

export async function removeSubscription(db: Db, endpoint: string): Promise<void> {
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint))
}
