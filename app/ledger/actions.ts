'use server'

import { revalidatePath } from 'next/cache'
import type { Db } from '@/db/client'
import { requireSession } from '@/lib/auth/session'
import { isLookupUrl, type AccountDetails } from '@/lib/ledger/accountDetails'
import { isWritableMonth } from '@/lib/ledger/format'
import { isFirstMonth, isTerm } from '@/lib/ledger/loanProgress'
import { AMOUNT_MAX, NAME_MAX, NOTE_MAX } from '@/lib/ledger/limits'
import {
  addAccount,
  closeMonth,
  markUnchanged,
  removeFromMonth,
  restoreAdded,
  restoreBalance,
  restoreClosed,
  restoreRemoved,
  saveAccountDetails,
  saveBalance,
  type AddedState,
  type BalanceState,
  type RemovedState,
} from '@/lib/ledger/month'
import { getDb } from '@/lib/server/db'

// What undo needs travels to the browser as plain JSON (dates as ISO strings) and comes back through
// the matching undo action, which validates it again.
export type BalanceWire = { amount: number; note: string | null; confirmedAt: string | null }
export type RemovedWire = { balance: BalanceWire; archivedAt: string | null }
export type AddedWire = { created: boolean; category: string; archivedAt: string | null }

export type SaveResult = { ok: true; prev: BalanceWire } | { ok: false }
export type RemoveResult = { ok: true; prev: RemovedWire } | { ok: false }
export type AddResult = { ok: true; accountId: number; prev: AddedWire } | { ok: false }
export type CloseResult = { ok: true; prev: string | null } | { ok: false }
export type DetailsResult = { ok: true; prev: AccountDetails } | { ok: false }
export type UndoResult = { ok: boolean }

const isAccountId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0
const isAmount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= AMOUNT_MAX
const isNote = (v: unknown): v is string | null => v === null || (typeof v === 'string' && [...v.trim()].length <= NOTE_MAX)
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim() !== '' && [...v.trim()].length <= max

function toDate(v: unknown): Date | null | undefined {
  if (v === null) return null
  if (typeof v !== 'string') return undefined
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? undefined : d
}

function balanceFromWire(v: unknown): BalanceState | null {
  if (typeof v !== 'object' || v === null) return null
  const w = v as Record<string, unknown>
  const confirmedAt = toDate(w.confirmedAt)
  if (!isAmount(w.amount) || !isNote(w.note) || confirmedAt === undefined) return null
  return { amount: w.amount, note: w.note, confirmedAt }
}

const balanceToWire = (b: BalanceState): BalanceWire => ({ ...b, confirmedAt: b.confirmedAt?.toISOString() ?? null })

// The browser only ever sees ok:false, never a database error.
async function run<T>(month: unknown, write: (db: Db, month: string, now: Date) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  const now = new Date()
  if (!isWritableMonth(month, now)) return { ok: false }
  try {
    const value = await write(getDb(), month, now)
    revalidatePath('/ledger', 'layout') // 走勢的總額也跟著變
    return { ok: true, value }
  } catch (e) {
    console.error('ledger action failed', e)
    return { ok: false }
  }
}

// Same contract as run(), for writes that are not about one month.
async function runAny<T>(write: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    const value = await write()
    revalidatePath('/ledger', 'layout')
    return { ok: true, value }
  } catch (e) {
    console.error('ledger action failed', e)
    return { ok: false }
  }
}

export async function saveBalanceAction(month: string, accountId: number, amount: number, note: string | null): Promise<SaveResult> {
  await requireSession()
  if (!isAccountId(accountId) || !isAmount(amount) || !isNote(note)) return { ok: false }
  const res = await run(month, (db, m, now) => saveBalance(db, m, accountId, amount, note, now))
  return res.ok ? { ok: true, prev: balanceToWire(res.value) } : { ok: false }
}

export async function unchangedAction(month: string, accountId: number): Promise<SaveResult> {
  await requireSession()
  if (!isAccountId(accountId)) return { ok: false }
  const res = await run(month, (db, m, now) => markUnchanged(db, m, accountId, now))
  return res.ok ? { ok: true, prev: balanceToWire(res.value) } : { ok: false }
}

export async function undoBalanceAction(month: string, accountId: number, prev: BalanceWire): Promise<UndoResult> {
  await requireSession()
  const state = balanceFromWire(prev)
  if (!isAccountId(accountId) || !state) return { ok: false }
  const res = await run(month, (db, m) => restoreBalance(db, m, accountId, state))
  return { ok: res.ok }
}

// Account details belong to the account, not a month, so there is no month argument.
function detailsFromWire(v: unknown): AccountDetails | null {
  if (typeof v !== 'object' || v === null) return null
  const w = v as Record<string, unknown>
  if (!isLookupUrl(w.lookupUrl) || !(w.originalAmount === null || isAmount(w.originalAmount)) || !isTerm(w.termMonths) || !isFirstMonth(w.firstPaymentMonth)) {
    return null
  }
  return { lookupUrl: w.lookupUrl, originalAmount: w.originalAmount, termMonths: w.termMonths, firstPaymentMonth: w.firstPaymentMonth }
}

// Saving and undoing are the same write: put these details on the account.
async function writeDetails(accountId: unknown, wire: unknown) {
  const details = detailsFromWire(wire)
  if (!isAccountId(accountId) || !details) return { ok: false as const }
  return runAny(() => saveAccountDetails(getDb(), accountId, details))
}

export async function saveAccountDetailsAction(accountId: number, details: AccountDetails): Promise<DetailsResult> {
  await requireSession()
  const res = await writeDetails(accountId, details)
  return res.ok ? { ok: true, prev: res.value } : { ok: false }
}

export async function undoAccountDetailsAction(accountId: number, prev: AccountDetails): Promise<UndoResult> {
  await requireSession()
  const res = await writeDetails(accountId, prev)
  return { ok: res.ok }
}

export async function removeAction(month: string, accountId: number): Promise<RemoveResult> {
  await requireSession()
  if (!isAccountId(accountId)) return { ok: false }
  const res = await run(month, (db, m, now) => removeFromMonth(db, m, accountId, now))
  if (!res.ok) return { ok: false }
  const { balance, archivedAt } = res.value
  return { ok: true, prev: { balance: balanceToWire(balance), archivedAt: archivedAt?.toISOString() ?? null } }
}

export async function undoRemoveAction(month: string, accountId: number, prev: RemovedWire): Promise<UndoResult> {
  await requireSession()
  const balance = balanceFromWire(prev?.balance)
  const archivedAt = toDate(prev?.archivedAt)
  if (!isAccountId(accountId) || !balance || archivedAt === undefined) return { ok: false }
  const state: RemovedState = { balance, archivedAt }
  const res = await run(month, (db, m) => restoreRemoved(db, m, accountId, state))
  return { ok: res.ok }
}

export async function addAction(month: string, side: 'asset' | 'liability', category: string, name: string, amount: number): Promise<AddResult> {
  await requireSession()
  if ((side !== 'asset' && side !== 'liability') || !isText(category, NAME_MAX) || !isText(name, NAME_MAX) || !isAmount(amount)) return { ok: false }
  const res = await run(month, (db, m, now) => addAccount(db, m, { side, category, name, amount }, now))
  if (!res.ok) return { ok: false }
  const { accountId, undo } = res.value
  return { ok: true, accountId, prev: { ...undo, archivedAt: undo.archivedAt?.toISOString() ?? null } }
}

export async function undoAddAction(month: string, accountId: number, prev: AddedWire): Promise<UndoResult> {
  await requireSession()
  const archivedAt = toDate(prev?.archivedAt)
  if (!isAccountId(accountId) || typeof prev?.created !== 'boolean' || !isText(prev.category, NAME_MAX) || archivedAt === undefined) {
    return { ok: false }
  }
  const state: AddedState = { created: prev.created, category: prev.category, archivedAt }
  const res = await run(month, (db, m, now) => restoreAdded(db, m, accountId, state, now))
  return { ok: res.ok }
}

export async function closeAction(month: string): Promise<CloseResult> {
  await requireSession()
  const res = await run(month, (db, m, now) => closeMonth(db, m, now))
  return res.ok ? { ok: true, prev: res.value?.toISOString() ?? null } : { ok: false }
}

export async function undoCloseAction(month: string, prev: string | null): Promise<UndoResult> {
  await requireSession()
  const closedAt = toDate(prev)
  if (closedAt === undefined) return { ok: false }
  const res = await run(month, (db, m) => restoreClosed(db, m, closedAt))
  return { ok: res.ok }
}
