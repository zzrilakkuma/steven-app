import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTestDb } from './db/setup'
import { crawlRuns, settings } from '@/db/schema'
import { getSettings, lastCrawl, setSearchPaused } from '@/lib/settings'
import type { Db } from '@/db/client'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
let db: Db

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
  db = ctx.db as unknown as Db
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

describe('settings', () => {
  it('getSettings 讀 id=1', async () => {
    expect(await getSettings(db)).toMatchObject({ searchPaused: false, quietStart: 23, quietEnd: 8 })
  })

  it('setSearchPaused 在沒有 settings 列時也能用', async () => {
    await db.delete(settings)
    await setSearchPaused(db, true)
    expect((await getSettings(db)).searchPaused).toBe(true)
    await setSearchPaused(db, false)
    const rows = await db.select().from(settings)
    expect(rows).toHaveLength(1)
    expect(rows[0].searchPaused).toBe(false)
  })

  it('getSettings 沒有列時回預設值', async () => {
    await db.delete(settings)
    expect(await getSettings(db)).toMatchObject({ searchPaused: false, quietStart: 23, quietEnd: 8 })
  })

  it('lastCrawl 取最新一次，含暫停；沒有紀錄回 null', async () => {
    expect(await lastCrawl(db)).toBeNull()
    const t = (h: number) => new Date(Date.UTC(2026, 11, 15, h))
    await db.insert(crawlRuns).values([
      { startedAt: t(1), finishedAt: t(1), status: 'ok' },
      { startedAt: t(2), finishedAt: null, status: 'error' },
      { startedAt: t(3), finishedAt: t(3), status: 'paused' },
    ])
    expect(await lastCrawl(db)).toEqual({ at: t(3), result: 'paused' })
    await db.insert(crawlRuns).values({ startedAt: t(4), finishedAt: null, status: 'blocked' })
    expect(await lastCrawl(db)).toEqual({ at: t(4), result: 'failed' })
  })
})
