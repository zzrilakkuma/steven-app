import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { pushSubscriptions } from '@/db/schema'
import { sendTestPush, TEST_PAYLOAD } from '@/lib/push/test'
import { webPushSender } from '@/lib/push/webpush'
import type { SendFn } from '@/lib/push/deliver'
import type { Db } from '@/db/client'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
let db: Db
const NOW = new Date(Date.UTC(2026, 11, 21, 4, 0))

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
  db = ctx.db as unknown as Db
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const addSub = (name: string) =>
  db.insert(pushSubscriptions).values({ endpoint: `https://push/${name}`, p256dh: 'p', auth: 'a' })
const sub = async (name: string) =>
  (await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, `https://push/${name}`)))[0]

describe('sendTestPush', () => {
  it('只送給這台，送到後記下 lastSuccessAt', async () => {
    await addSub('me')
    await addSub('other')
    const got: string[] = []
    const send: SendFn = async (s, payload) => {
      got.push(s.endpoint)
      expect(payload).toBe(TEST_PAYLOAD)
      return { statusCode: 201 }
    }
    expect(await sendTestPush(db, 'https://push/me', send, NOW)).toBe('ok')
    expect(got).toEqual(['https://push/me'])
    expect((await sub('me')).lastSuccessAt).toEqual(NOW)
  })

  it('資料庫裡沒有這台：回 gone，不送', async () => {
    let called = false
    const r = await sendTestPush(db, 'https://push/none', async () => ((called = true), { statusCode: 201 }), NOW)
    expect(r).toBe('gone')
    expect(called).toBe(false)
  })

  it('410：刪掉這台並回 gone', async () => {
    await addSub('me')
    expect(await sendTestPush(db, 'https://push/me', async () => ({ statusCode: 410 }), NOW)).toBe('gone')
    expect(await sub('me')).toBeUndefined()
  })

  it('500 或丟例外：回 failed，failedCount +1，留著這台', async () => {
    await addSub('me')
    expect(await sendTestPush(db, 'https://push/me', async () => ({ statusCode: 500 }), NOW)).toBe('failed')
    const boom: SendFn = async () => {
      throw new Error('network')
    }
    expect(await sendTestPush(db, 'https://push/me', boom, NOW)).toBe('failed')
    expect((await sub('me')).failedCount).toBe(2)
  })
})

describe('webPushSender', () => {
  it('缺任何一把金鑰就回 null', () => {
    expect(webPushSender({ VAPID_PRIVATE_KEY: 'x', VAPID_SUBJECT: 'mailto:a@b.c' })).toBeNull()
    expect(webPushSender({ VAPID_PUBLIC_KEY: 'x', VAPID_SUBJECT: 'mailto:a@b.c' })).toBeNull()
    expect(webPushSender({ VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y' })).toBeNull()
  })
  it('公鑰可以用 NEXT_PUBLIC_VAPID_PUBLIC_KEY 代替（Vercel）', () => {
    expect(webPushSender({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y', VAPID_SUBJECT: 'mailto:a@b.c' })).toBeTypeOf('function')
  })
})
