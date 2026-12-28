'use server'

import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth/session'
import { getDb } from '@/lib/server/db'
import type { Db } from '@/db/client'
import { NOTE_MAX, restoreMark, setNote, setStars, setStatus, type Mark } from '@/lib/hunt/marks'
import { addSeenPlaces } from '@/lib/hunt/seenPlaces'

export type MarkResult = { ok: true; prev: Mark } | { ok: false }

const isPlaceId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0
const INT4_MAX = 2 ** 31 - 1

function isMark(v: unknown): v is Mark {
  if (typeof v !== 'object' || v === null) return false
  const m = v as Record<string, unknown>
  return (
    (m.status === 'none' || m.status === 'favorite' || m.status === 'dismissed') &&
    (m.stars === null || (Number.isInteger(m.stars) && (m.stars as number) >= 1 && (m.stars as number) <= 5)) &&
    (m.note === null || (typeof m.note === 'string' && m.note.length <= NOTE_MAX))
  )
}

// 呼叫端只會看到 ok:false，不把資料庫錯誤細節傳回瀏覽器
async function run(placeId: unknown, write: (db: Db, id: number, now: Date) => Promise<Mark>): Promise<MarkResult> {
  if (!isPlaceId(placeId)) return { ok: false }
  try {
    const prev = await write(getDb(), placeId, new Date())
    revalidatePath('/hunt', 'layout') // 小報、詳細頁、比較頁都要看到新的 mark
    return { ok: true, prev }
  } catch (e) {
    console.error('hunt mark action failed', e)
    return { ok: false }
  }
}

export async function favoriteAction(placeId: number): Promise<MarkResult> {
  await requireSession()
  return run(placeId, (db, id, now) => setStatus(db, id, 'favorite', now))
}

export async function unfavoriteAction(placeId: number): Promise<MarkResult> {
  await requireSession()
  return run(placeId, (db, id, now) => setStatus(db, id, 'none', now))
}

export async function dismissAction(placeId: number): Promise<MarkResult> {
  await requireSession()
  return run(placeId, (db, id, now) => setStatus(db, id, 'dismissed', now))
}

export async function undoAction(placeId: number, prev: Mark): Promise<MarkResult> {
  await requireSession()
  if (!isMark(prev)) return { ok: false }
  const mark: Mark = { status: prev.status, stars: prev.stars, note: prev.note }
  return run(placeId, (db, id, now) => restoreMark(db, id, mark, now))
}

export async function starsAction(placeId: number, stars: number | null): Promise<MarkResult> {
  await requireSession()
  return run(placeId, (db, id, now) => setStars(db, id, stars, now))
}

export async function noteAction(placeId: number, note: string): Promise<MarkResult> {
  await requireSession()
  if (typeof note !== 'string') return { ok: false }
  return run(placeId, (db, id, now) => setNote(db, id, note, now))
}

// 不 revalidate：畫面已經是看過了，每點一下就重抓地圖不值得
export async function seenAction(placeIds: number[]): Promise<{ ok: boolean }> {
  await requireSession()
  if (!Array.isArray(placeIds)) return { ok: false }
  try {
    await addSeenPlaces(getDb(), placeIds.filter((id) => isPlaceId(id) && id <= INT4_MAX), new Date())
    return { ok: true }
  } catch (e) {
    console.error('hunt seen action failed', e)
    return { ok: false }
  }
}
