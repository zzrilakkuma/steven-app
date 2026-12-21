import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { listings, pushSubscriptions } from '@/db/schema'
import { sendPushes } from '@/lib/notify/send'
import type { SendFn } from '@/lib/push/deliver'
import type { PushMessage } from '@/lib/notify/plan'
import type { Db } from '@/db/client'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
let db: Db
const NOW = new Date(Date.UTC(2026, 11, 11, 4, 0))

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
  db = ctx.db as unknown as Db
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

async function seedListing(sourceId: string) {
  const [l] = await db.insert(listings).values({ sourceId, firstSeenAt: NOW, lastSeenAt: NOW, matched: true }).returning()
  return l.id
}
const addSub = (name: string) =>
  db.insert(pushSubscriptions).values({ endpoint: `https://push/${name}`, p256dh: 'p', auth: 'a' })
const msg = (id: number, kind: 'new' | 'rematch' = 'new'): PushMessage => ({
  title: 't', body: 'b', url: '/hunt', listingIds: [id], items: [{ listingId: id, kind }],
})
const sub = async (name: string) =>
  (await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, `https://push/${name}`)))[0]
const listing = async (id: number) => (await db.select().from(listings).where(eq(listings.id, id)))[0]

describe('sendPushes', () => {
  it('410 刪 subscription，另一台成功即 markNotified', async () => {
    const id = await seedListing('1')
    await addSub('gone')
    await addSub('ok')
    const send: SendFn = async (s) => ({ statusCode: s.endpoint.endsWith('gone') ? 410 : 201 })
    const r = await sendPushes(db, [msg(id)], send, NOW)
    expect(r).toEqual({ sent: 1, failed: 0 })
    expect(await sub('gone')).toBeUndefined()
    expect((await sub('ok')).lastSuccessAt).toEqual(NOW)
    expect((await listing(id)).notifiedAt).toEqual(NOW)
  })

  it('全部 500：不寫 notified_at，failed_count +1', async () => {
    const id = await seedListing('1')
    await addSub('a')
    await addSub('b')
    const r = await sendPushes(db, [msg(id)], async () => ({ statusCode: 500 }), NOW)
    expect(r.sent).toBe(0)
    expect((await listing(id)).notifiedAt).toBeNull()
    expect((await sub('a')).failedCount).toBe(1)
    expect((await sub('b')).failedCount).toBe(1)
  })

  it('丟例外（statusCode）也視為失敗；404 刪除', async () => {
    const id = await seedListing('1')
    await addSub('a')
    await addSub('b')
    const send: SendFn = async (s) => {
      throw s.endpoint.endsWith('a') ? { statusCode: 404 } : new Error('network')
    }
    await sendPushes(db, [msg(id)], send, NOW)
    expect(await sub('a')).toBeUndefined()
    expect((await sub('b')).failedCount).toBe(1)
    expect((await listing(id)).notifiedAt).toBeNull()
  })

  it('零個 subscription：不 markNotified', async () => {
    const id = await seedListing('1')
    const r = await sendPushes(db, [msg(id)], async () => ({ statusCode: 201 }), NOW)
    expect(r).toEqual({ sent: 0, failed: 0 })
    expect((await listing(id)).notifiedAt).toBeNull()
  })

  it('依原事件種類 markNotified；payload 為 title/body/url 且 body 截 400 字', async () => {
    const a = await seedListing('1')
    const b = await seedListing('2')
    await addSub('ok')
    const payloads: string[] = []
    const send: SendFn = async (_s, p) => {
      payloads.push(p)
      return { statusCode: 201 }
    }
    const m: PushMessage = {
      title: 't', body: 'x'.repeat(500), url: '/hunt', listingIds: [a, b],
      items: [{ listingId: a, kind: 'new' }, { listingId: b, kind: 'rematch' }],
    }
    await sendPushes(db, [m], send, NOW)
    expect(JSON.parse(payloads[0])).toEqual({ title: 't', body: 'x'.repeat(400), url: '/hunt' })
    expect(await listing(a)).toMatchObject({ notifiedAt: NOW, rematchNotifiedAt: null })
    expect(await listing(b)).toMatchObject({ notifiedAt: NOW, rematchNotifiedAt: NOW })
  })
})
