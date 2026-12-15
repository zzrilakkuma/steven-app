import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { freshTestDb } from '../db/setup'
import { listingMarks, places } from '@/db/schema'
import { restoreMark, setNote, setStars, setStatus } from '@/lib/hunt/marks'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const NOW = new Date('2026-12-15T02:00:00Z')
const LATER = new Date('2026-12-15T03:00:00Z')
const EMPTY = { status: 'none', stars: null, note: null }

let n = 0
async function place() {
  const [p] = await ctx.db.insert(places).values({ fingerprint: `fp${++n}` }).returning()
  return p.id
}
async function markOf(placeId: number) {
  const [m] = await ctx.db.select().from(listingMarks).where(eq(listingMarks.placeId, placeId))
  return m
}

describe('marks', () => {
  it('first write returns an empty prev mark', async () => {
    const p = await place()
    expect(await setStatus(ctx.db, p, 'favorite', NOW)).toEqual(EMPTY)
    const m = await markOf(p)
    expect(m.status).toBe('favorite')
    expect(m.updatedAt).toEqual(NOW)
  })

  it('setStatus returns the mark before the change', async () => {
    const p = await place()
    await setStatus(ctx.db, p, 'favorite', NOW)
    await setStars(ctx.db, p, 4, NOW)
    expect(await setStatus(ctx.db, p, 'dismissed', LATER)).toEqual({ status: 'favorite', stars: 4, note: null })
    expect((await markOf(p)).status).toBe('dismissed')
  })

  it('stars also favorites the place', async () => {
    const p = await place()
    await setStatus(ctx.db, p, 'dismissed', NOW)
    expect(await setStars(ctx.db, p, 3, LATER)).toEqual({ status: 'dismissed', stars: null, note: null })
    const m = await markOf(p)
    expect(m.status).toBe('favorite')
    expect(m.stars).toBe(3)
  })

  it('setStars(null) clears stars and keeps status', async () => {
    const p = await place()
    await setStars(ctx.db, p, 5, NOW)
    await setStars(ctx.db, p, null, LATER)
    const m = await markOf(p)
    expect(m.status).toBe('favorite')
    expect(m.stars).toBeNull()
  })

  it('setStars(null) on a new place leaves status none', async () => {
    const p = await place()
    await setStars(ctx.db, p, null, NOW)
    expect((await markOf(p)).status).toBe('none')
  })

  it('stars outside 1–5 throw', async () => {
    const p = await place()
    await expect(setStars(ctx.db, p, 6, NOW)).rejects.toThrow()
    await expect(setStars(ctx.db, p, 0, NOW)).rejects.toThrow()
    await expect(setStars(ctx.db, p, 2.5, NOW)).rejects.toThrow()
    expect(await markOf(p)).toBeUndefined()
  })

  it('note is trimmed; blank stores null; status untouched', async () => {
    const p = await place()
    await setStatus(ctx.db, p, 'favorite', NOW)
    await setNote(ctx.db, p, '  採光好  ', NOW)
    expect((await markOf(p)).note).toBe('採光好')
    expect(await setNote(ctx.db, p, '   \n ', LATER)).toEqual({ status: 'favorite', stars: null, note: '採光好' })
    const m = await markOf(p)
    expect(m.note).toBeNull()
    expect(m.status).toBe('favorite')
  })

  it('note over 2000 characters throws', async () => {
    const p = await place()
    await expect(setNote(ctx.db, p, '字'.repeat(2001), NOW)).rejects.toThrow()
    await setNote(ctx.db, p, '字'.repeat(2000), NOW)
    expect((await markOf(p)).note).toHaveLength(2000)
  })

  it('restoreMark puts back all three fields', async () => {
    const p = await place()
    await setStars(ctx.db, p, 4, NOW)
    await setNote(ctx.db, p, '有電梯', NOW)
    const prev = await setStatus(ctx.db, p, 'dismissed', NOW)
    expect(await restoreMark(ctx.db, p, prev, LATER)).toEqual({ status: 'dismissed', stars: 4, note: '有電梯' })
    const m = await markOf(p)
    expect({ status: m.status, stars: m.stars, note: m.note }).toEqual({ status: 'favorite', stars: 4, note: '有電梯' })
    expect(m.updatedAt).toEqual(LATER)
  })

  it('restoreMark to an empty mark on a place with no row', async () => {
    const p = await place()
    expect(await restoreMark(ctx.db, p, { status: 'none', stars: null, note: null }, NOW)).toEqual(EMPTY)
    expect((await markOf(p)).status).toBe('none')
  })
})
