import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { pushSubscriptions } from '@/db/schema'
import { parseSubscription, removeSubscription, saveSubscription } from '@/lib/push/subscriptions'
import type { Db } from '@/db/client'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
let db: Db
const T1 = new Date(Date.UTC(2026, 11, 15, 1, 0))
const T2 = new Date(Date.UTC(2026, 11, 15, 2, 0))

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
  db = ctx.db as unknown as Db
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const SUB = { endpoint: 'https://push.example/abc', keys: { p256dh: 'pkey', auth: 'akey' } }

describe('parseSubscription', () => {
  it('接受 https endpoint 與兩把非空 key，多的欄位丟掉', () => {
    expect(parseSubscription({ ...SUB, expirationTime: null })).toEqual(SUB)
  })
  it('拒絕 http endpoint', () => {
    expect(() => parseSubscription({ ...SUB, endpoint: 'http://push.example/abc' })).toThrow()
  })
  it('拒絕缺 keys 或 key 是空字串', () => {
    expect(() => parseSubscription({ endpoint: SUB.endpoint })).toThrow()
    expect(() => parseSubscription({ endpoint: SUB.endpoint, keys: { p256dh: 'p' } })).toThrow()
    expect(() => parseSubscription({ endpoint: SUB.endpoint, keys: { p256dh: '', auth: 'a' } })).toThrow()
  })
  it('拒絕非物件', () => {
    for (const v of [null, undefined, 'https://x', 42, []]) expect(() => parseSubscription(v)).toThrow()
  })
})

describe('saveSubscription / removeSubscription', () => {
  it('同一個 endpoint 存兩次只有一列，第二次把 failedCount 歸零並更新 key', async () => {
    await saveSubscription(db, SUB, 'iPhone', T1)
    await db.update(pushSubscriptions).set({ failedCount: 3 })
    await saveSubscription(db, { ...SUB, keys: { p256dh: 'p2', auth: 'a2' } }, 'iPhone', T2)
    const rows = await db.select().from(pushSubscriptions)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ endpoint: SUB.endpoint, p256dh: 'p2', auth: 'a2', failedCount: 0, deviceName: 'iPhone' })
    expect(rows[0].createdAt.getTime()).toBe(T1.getTime())
  })

  it('removeSubscription 刪掉那一列，不動其他台', async () => {
    await saveSubscription(db, SUB, null, T1)
    await saveSubscription(db, { ...SUB, endpoint: 'https://push.example/other' }, null, T1)
    await removeSubscription(db, SUB.endpoint)
    const rows = await db.select().from(pushSubscriptions)
    expect(rows.map((r) => r.endpoint)).toEqual(['https://push.example/other'])
  })
})
