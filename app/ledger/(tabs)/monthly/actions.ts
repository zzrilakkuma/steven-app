'use server'

import { revalidatePath } from 'next/cache'
import type { Db } from '@/db/client'
import { requireSession } from '@/lib/auth/session'
import { AMOUNT_MAX, NAME_MAX } from '@/lib/ledger/limits'
import {
  addRecurring,
  changeAmount,
  changePayFrom,
  restoreAddedRecurring,
  restoreAmount,
  restoreEndMonth,
  restorePayFrom,
  setEndMonth,
  type AmountUndo,
} from '@/lib/ledger/recurring'
import { getDb } from '@/lib/server/db'
import { taipeiMonth } from '@/lib/time'

// Same shape as ../actions.ts: validate at the boundary, one transaction, return what undo needs as plain JSON,
// and give the browser ok:false rather than a database error. The month is always the server's current month.

export type AmountResult = { ok: true; prev: AmountUndo } | { ok: false }
export type PayFromResult = { ok: true; prev: string | null } | { ok: false }
export type EndResult = { ok: true; prev: string | null } | { ok: false }
export type AddRecurringResult = { ok: true; id: number } | { ok: false }
export type UndoResult = { ok: boolean }

const isId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0
const isAmount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= AMOUNT_MAX
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && [...v.trim()].length <= NAME_MAX
const isOptionalText = (v: unknown): v is string | null => v === null || (typeof v === 'string' && [...v.trim()].length <= NAME_MAX)
const isMonth = (v: unknown): v is string | null => v === null || (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v))

function amountUndoFromWire(v: unknown): AmountUndo | null {
  if (typeof v !== 'object' || v === null) return null
  const w = v as Record<string, unknown>
  if (w.kind === 'inPlace' && isAmount(w.amount)) return { kind: 'inPlace', amount: w.amount }
  if (w.kind === 'split' && isId(w.newId) && isMonth(w.endMonth)) return { kind: 'split', newId: w.newId, endMonth: w.endMonth }
  return null
}

async function run<T>(write: (db: Db, month: string) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    const value = await write(getDb(), taipeiMonth(new Date()))
    revalidatePath('/ledger', 'layout') // 月結流程的固定支出和總結也跟著變
    return { ok: true, value }
  } catch (e) {
    console.error('recurring action failed', e)
    return { ok: false }
  }
}

export async function changeAmountAction(id: number, amount: number): Promise<AmountResult> {
  await requireSession()
  if (!isId(id) || !isAmount(amount)) return { ok: false }
  const res = await run((db, month) => changeAmount(db, month, id, amount))
  return res.ok ? { ok: true, prev: res.value } : { ok: false }
}

export async function undoAmountAction(id: number, prev: AmountUndo): Promise<UndoResult> {
  await requireSession()
  const undo = amountUndoFromWire(prev)
  if (!isId(id) || !undo) return { ok: false }
  const res = await run((db) => restoreAmount(db, id, undo))
  return { ok: res.ok }
}

export async function changePayFromAction(id: number, payFrom: string | null): Promise<PayFromResult> {
  await requireSession()
  if (!isId(id) || !isOptionalText(payFrom)) return { ok: false }
  const res = await run((db) => changePayFrom(db, id, payFrom))
  return res.ok ? { ok: true, prev: res.value } : { ok: false }
}

export async function undoPayFromAction(id: number, prev: string | null): Promise<UndoResult> {
  await requireSession()
  if (!isId(id) || !isOptionalText(prev)) return { ok: false }
  const res = await run((db) => restorePayFrom(db, id, prev))
  return { ok: res.ok }
}

/** 「不付了」：這個月寫成最後一個月。 */
export async function stopAction(id: number): Promise<EndResult> {
  await requireSession()
  if (!isId(id)) return { ok: false }
  const res = await run((db, month) => setEndMonth(db, month, id, month))
  return res.ok ? { ok: true, prev: res.value } : { ok: false }
}

/** 「還是要付」：把這個月的結束拿掉。 */
export async function resumeAction(id: number): Promise<EndResult> {
  await requireSession()
  if (!isId(id)) return { ok: false }
  const res = await run((db, month) => setEndMonth(db, month, id, null))
  return res.ok ? { ok: true, prev: res.value } : { ok: false }
}

export async function undoEndAction(id: number, prev: string | null): Promise<UndoResult> {
  await requireSession()
  if (!isId(id) || !isMonth(prev)) return { ok: false }
  const res = await run((db) => restoreEndMonth(db, id, prev))
  return { ok: res.ok }
}

export async function addRecurringAction(category: string, name: string, amount: number, payFrom: string | null): Promise<AddRecurringResult> {
  await requireSession()
  if (!isText(category) || !isText(name) || !isAmount(amount) || !isOptionalText(payFrom)) return { ok: false }
  const res = await run((db, month) => addRecurring(db, month, { category, name, amount, payFrom }))
  return res.ok ? { ok: true, id: res.value } : { ok: false }
}

export async function undoAddRecurringAction(id: number): Promise<UndoResult> {
  await requireSession()
  if (!isId(id)) return { ok: false }
  const res = await run((db, month) => restoreAddedRecurring(db, month, id))
  return { ok: res.ok }
}
