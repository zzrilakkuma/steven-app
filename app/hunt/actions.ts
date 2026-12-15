'use server'

import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth/session'
import { getDb } from '@/lib/server/db'
import type { Db } from '@/db/client'
import { NOTE_MAX, restoreMark, setNote, setStars, setStatus, type Mark } from '@/lib/hunt/marks'

export type MarkResult = { ok: true; prev: Mark } | { ok: false }

const isPlaceId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0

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
    revalidatePath('/hunt')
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
  return run(placeId, async (db, id, now) => {
    // restoreMark 不回傳舊值；先讀一次讓呼叫端拿到還原前的 mark
    const before = await setStatus(db, id, mark.status, now)
    await restoreMark(db, id, mark, now)
    return before
  })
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
