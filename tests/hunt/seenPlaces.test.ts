import { afterAll, beforeEach, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { places, seenPlaces } from '@/db/schema'
import { addSeenPlaces, getSeenPlaceIds } from '@/lib/hunt/seenPlaces'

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

async function place() {
  const [p] = await ctx.db.insert(places).values({}).returning()
  return p.id
}

it('adding again is harmless and keeps the first time', async () => {
  const a = await place()
  const b = await place()
  await addSeenPlaces(ctx.db, [a, a], NOW)
  await addSeenPlaces(ctx.db, [a, b], LATER)
  expect((await getSeenPlaceIds(ctx.db)).sort()).toEqual([a, b])
  const rows = await ctx.db.select().from(seenPlaces)
  expect(rows.find((r) => r.placeId === a)?.seenAt).toEqual(NOW)
})

it('skips places that no longer exist and saves the rest', async () => {
  const a = await place()
  await addSeenPlaces(ctx.db, [a + 100, a], NOW)
  await addSeenPlaces(ctx.db, [a + 100], NOW)
  await addSeenPlaces(ctx.db, [], NOW)
  expect(await getSeenPlaceIds(ctx.db)).toEqual([a])
})
