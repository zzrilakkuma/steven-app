import { and, desc, eq, gt, isNull, lt, max } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerAccounts, ledgerBalances, ledgerSnapshots } from '@/db/schema'
import { parseLookupUrl, type AccountDetails } from './accountDetails'
import { isFirstMonth, isTerm } from './loanProgress'
import { AMOUNT_MAX, NAME_MAX, NOTE_MAX } from './limits'
import { buildMonthView, type MonthView } from './monthView'
import type { Side } from './totals'

// The writes behind the month-close screen (spec section 6). Each one runs in a transaction, returns what it
// replaced, and has a restore function that puts that back. Months are 'YYYY-MM-01' strings.


type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** What one balance row held before a write. */
export type BalanceState = { amount: number; note: string | null; confirmedAt: Date | null }
export type RemovedState = { balance: BalanceState; archivedAt: Date | null }
/** Enough to take an added account back out of the month. */
export type AddedState = { created: boolean; category: string; archivedAt: Date | null }

function checkAmount(amount: number) {
  if (!Number.isInteger(amount) || amount < 0 || amount > AMOUNT_MAX) throw new Error('amount must be an integer from 0 to 2,000,000,000')
}

function cleanNote(note: string | null): string | null {
  const t = note?.trim() ?? ''
  if ([...t].length > NOTE_MAX) throw new Error(`note longer than ${NOTE_MAX} characters`)
  return t === '' ? null : t
}

// Create the month's snapshot if it is missing, copying the previous snapshot's balances for accounts that are
// still active, confirmedAt null. The unique month key makes a repeat do nothing, and a later call never copies again,
// so a row removed from the month stays removed.
async function ensureSnapshot(tx: Tx, month: string): Promise<number> {
  const [created] = await tx
    .insert(ledgerSnapshots)
    .values({ month })
    .onConflictDoNothing({ target: ledgerSnapshots.month })
    .returning({ id: ledgerSnapshots.id })
  if (!created) {
    const [existing] = await tx.select({ id: ledgerSnapshots.id }).from(ledgerSnapshots).where(eq(ledgerSnapshots.month, month))
    return existing.id
  }
  const [previous] = await tx
    .select({ id: ledgerSnapshots.id })
    .from(ledgerSnapshots)
    .where(lt(ledgerSnapshots.month, month))
    .orderBy(desc(ledgerSnapshots.month))
    .limit(1)
  if (previous) {
    const rows = await tx
      .select({ accountId: ledgerBalances.accountId, amount: ledgerBalances.amount, note: ledgerBalances.note })
      .from(ledgerBalances)
      .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, ledgerBalances.accountId))
      .where(and(eq(ledgerBalances.snapshotId, previous.id), isNull(ledgerAccounts.archivedAt)))
    if (rows.length > 0) {
      await tx
        .insert(ledgerBalances)
        .values(rows.map((r) => ({ snapshotId: created.id, accountId: r.accountId, amount: r.amount, note: r.note, confirmedAt: null })))
        .onConflictDoNothing()
    }
  }
  return created.id
}

async function snapshotId(tx: Tx, month: string): Promise<number> {
  const [s] = await tx.select({ id: ledgerSnapshots.id }).from(ledgerSnapshots).where(eq(ledgerSnapshots.month, month))
  if (!s) throw new Error(`no snapshot for ${month}`)
  return s.id
}

async function lockBalance(tx: Tx, snapId: number, accountId: number): Promise<BalanceState> {
  const [row] = await tx
    .select({ amount: ledgerBalances.amount, note: ledgerBalances.note, confirmedAt: ledgerBalances.confirmedAt })
    .from(ledgerBalances)
    .where(and(eq(ledgerBalances.snapshotId, snapId), eq(ledgerBalances.accountId, accountId)))
    .for('update')
  if (!row) throw new Error(`account ${accountId} has no balance this month`)
  return row
}

/** Does any later snapshot hold a balance for this account? Archiving only means "gone from the latest month". */
async function usedLater(tx: Tx, month: string, accountId: number): Promise<boolean> {
  const [row] = await tx
    .select({ id: ledgerBalances.accountId })
    .from(ledgerBalances)
    .innerJoin(ledgerSnapshots, eq(ledgerSnapshots.id, ledgerBalances.snapshotId))
    .where(and(eq(ledgerBalances.accountId, accountId), gt(ledgerSnapshots.month, month)))
    .limit(1)
  return !!row
}

async function isLatestMonth(tx: Tx, month: string): Promise<boolean> {
  const [row] = await tx.select({ id: ledgerSnapshots.id }).from(ledgerSnapshots).where(gt(ledgerSnapshots.month, month)).limit(1)
  return !row
}

/** Save an amount (and note) and mark the row seen. Returns the row as it was. */
export async function saveBalance(db: Db, month: string, accountId: number, amount: number, note: string | null, now: Date): Promise<BalanceState> {
  checkAmount(amount)
  const cleaned = cleanNote(note)
  return db.transaction(async (tx) => {
    const snap = await ensureSnapshot(tx, month)
    const prev = await lockBalance(tx, snap, accountId)
    await tx
      .update(ledgerBalances)
      .set({ amount, note: cleaned, confirmedAt: now })
      .where(and(eq(ledgerBalances.snapshotId, snap), eq(ledgerBalances.accountId, accountId)))
    return prev
  })
}

export type { AccountDetails }

/** Save an account's lookup link, original amount and schedule (not tied to a month). Returns what they were. */
export async function saveAccountDetails(db: Db, accountId: number, next: AccountDetails): Promise<AccountDetails> {
  if (next.lookupUrl !== null && parseLookupUrl(next.lookupUrl).kind !== 'ok') throw new Error('lookup url must be an http(s) link')
  if (next.originalAmount !== null) checkAmount(next.originalAmount)
  if (!isTerm(next.termMonths)) throw new Error('term must be 1 to 600 installments')
  if (!isFirstMonth(next.firstPaymentMonth)) throw new Error("first payment month must be 'YYYY-MM-01'")
  return db.transaction(async (tx) => {
    const [prev] = await tx
      .select({
        lookupUrl: ledgerAccounts.lookupUrl,
        originalAmount: ledgerAccounts.originalAmount,
        termMonths: ledgerAccounts.termMonths,
        firstPaymentMonth: ledgerAccounts.firstPaymentMonth,
      })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.id, accountId))
      .for('update')
    if (!prev) throw new Error(`unknown account ${accountId}`)
    const { lookupUrl, originalAmount, termMonths, firstPaymentMonth } = next
    await tx.update(ledgerAccounts).set({ lookupUrl, originalAmount, termMonths, firstPaymentMonth }).where(eq(ledgerAccounts.id, accountId))
    return prev
  })
}

/** 「沒變」: keep the amount, write only confirmedAt. Returns the row as it was. */
export function markUnchanged(db: Db, month: string, accountId: number, now: Date): Promise<BalanceState> {
  return db.transaction(async (tx) => {
    const snap = await ensureSnapshot(tx, month)
    const prev = await lockBalance(tx, snap, accountId)
    await tx
      .update(ledgerBalances)
      .set({ confirmedAt: now })
      .where(and(eq(ledgerBalances.snapshotId, snap), eq(ledgerBalances.accountId, accountId)))
    return prev
  })
}

/** Undo for saveBalance and markUnchanged: put all three fields back. */
export async function restoreBalance(db: Db, month: string, accountId: number, prev: BalanceState): Promise<void> {
  checkAmount(prev.amount)
  const note = cleanNote(prev.note)
  return db.transaction(async (tx) => {
    const snap = await snapshotId(tx, month)
    await lockBalance(tx, snap, accountId)
    await tx
      .update(ledgerBalances)
      .set({ amount: prev.amount, note, confirmedAt: prev.confirmedAt })
      .where(and(eq(ledgerBalances.snapshotId, snap), eq(ledgerBalances.accountId, accountId)))
  })
}

/** 「這個月沒有了」: take the row out of this month and archive the account, unless a later month still uses it. */
export function removeFromMonth(db: Db, month: string, accountId: number, now: Date): Promise<RemovedState> {
  return db.transaction(async (tx) => {
    const snap = await ensureSnapshot(tx, month)
    const balance = await lockBalance(tx, snap, accountId)
    const [account] = await tx
      .select({ archivedAt: ledgerAccounts.archivedAt })
      .from(ledgerAccounts)
      .where(eq(ledgerAccounts.id, accountId))
      .for('update')
    await tx.delete(ledgerBalances).where(and(eq(ledgerBalances.snapshotId, snap), eq(ledgerBalances.accountId, accountId)))
    if (account.archivedAt === null && !(await usedLater(tx, month, accountId))) {
      await tx.update(ledgerAccounts).set({ archivedAt: now }).where(eq(ledgerAccounts.id, accountId))
    }
    return { balance, archivedAt: account.archivedAt }
  })
}

/** Undo for removeFromMonth: the row comes back as it was, and so does the account's archive flag. */
export async function restoreRemoved(db: Db, month: string, accountId: number, prev: RemovedState): Promise<void> {
  checkAmount(prev.balance.amount)
  const note = cleanNote(prev.balance.note)
  return db.transaction(async (tx) => {
    const snap = await ensureSnapshot(tx, month)
    await tx
      .insert(ledgerBalances)
      .values({ snapshotId: snap, accountId, amount: prev.balance.amount, note, confirmedAt: prev.balance.confirmedAt })
      .onConflictDoUpdate({
        target: [ledgerBalances.snapshotId, ledgerBalances.accountId],
        set: { amount: prev.balance.amount, note, confirmedAt: prev.balance.confirmedAt },
      })
    await tx.update(ledgerAccounts).set({ archivedAt: prev.archivedAt }).where(eq(ledgerAccounts.id, accountId))
  })
}

/**
 * Add an account to this month (the category is the group it was added in). A name that already exists, archived
 * or not, is reused; one that is already in this month is refused.
 */
export async function addAccount(
  db: Db,
  month: string,
  input: { side: Side; category: string; name: string; amount: number },
  now: Date,
): Promise<{ accountId: number; undo: AddedState }> {
  const name = input.name.trim()
  const category = input.category.trim()
  if (name === '' || [...name].length > NAME_MAX) throw new Error(`name must be 1–${NAME_MAX} characters`)
  if (category === '' || [...category].length > NAME_MAX) throw new Error('category is required')
  if (input.side !== 'asset' && input.side !== 'liability') throw new Error('unknown side')
  checkAmount(input.amount)
  return db.transaction(async (tx) => {
    const snap = await ensureSnapshot(tx, month)
    const latest = await isLatestMonth(tx, month)
    const [existing] = await tx
      .select()
      .from(ledgerAccounts)
      .where(and(eq(ledgerAccounts.side, input.side), eq(ledgerAccounts.name, name)))
      .for('update')

    let accountId: number
    let undo: AddedState
    if (!existing) {
      const [{ top }] = await tx
        .select({ top: max(ledgerAccounts.sortOrder) })
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.side, input.side))
      const [created] = await tx
        .insert(ledgerAccounts)
        .values({ side: input.side, category, name, sortOrder: (top ?? -1) + 1, archivedAt: latest ? null : now })
        .returning({ id: ledgerAccounts.id })
      accountId = created.id
      undo = { created: true, category, archivedAt: null }
    } else {
      const [there] = await tx
        .select({ id: ledgerBalances.accountId })
        .from(ledgerBalances)
        .where(and(eq(ledgerBalances.snapshotId, snap), eq(ledgerBalances.accountId, existing.id)))
      if (there) throw new Error('that account is already in this month')
      accountId = existing.id
      undo = { created: false, category: existing.category, archivedAt: existing.archivedAt }
      await tx
        .update(ledgerAccounts)
        .set({ category, archivedAt: latest ? null : existing.archivedAt })
        .where(eq(ledgerAccounts.id, existing.id))
    }
    await tx.insert(ledgerBalances).values({ snapshotId: snap, accountId, amount: input.amount, note: null, confirmedAt: now })
    return { accountId, undo }
  })
}

/** Undo for addAccount: the balance row goes; a new account is archived (never deleted), an old one gets its flags back. */
export function restoreAdded(db: Db, month: string, accountId: number, prev: AddedState, now: Date): Promise<void> {
  return db.transaction(async (tx) => {
    const snap = await snapshotId(tx, month)
    await tx.delete(ledgerBalances).where(and(eq(ledgerBalances.snapshotId, snap), eq(ledgerBalances.accountId, accountId)))
    await tx
      .update(ledgerAccounts)
      .set(prev.created ? { archivedAt: now } : { category: prev.category, archivedAt: prev.archivedAt })
      .where(eq(ledgerAccounts.id, accountId))
  })
}

/** 結好了: write closedAt. Already closed keeps its first timestamp. Returns the previous closedAt. */
export function closeMonth(db: Db, month: string, now: Date): Promise<Date | null> {
  return db.transaction(async (tx) => {
    const snap = await ensureSnapshot(tx, month)
    const [row] = await tx.select({ closedAt: ledgerSnapshots.closedAt }).from(ledgerSnapshots).where(eq(ledgerSnapshots.id, snap)).for('update')
    if (row.closedAt === null) await tx.update(ledgerSnapshots).set({ closedAt: now }).where(eq(ledgerSnapshots.id, snap))
    return row.closedAt
  })
}

/** Undo for closeMonth. */
export function restoreClosed(db: Db, month: string, prev: Date | null): Promise<void> {
  return db.transaction(async (tx) => {
    const snap = await snapshotId(tx, month)
    await tx.update(ledgerSnapshots).set({ closedAt: prev }).where(eq(ledgerSnapshots.id, snap))
  })
}

/** Read everything the screen needs for one month. Nothing is written, so a month nobody has touched stays unstored. */
export async function loadMonthView(db: Db, month: string): Promise<MonthView> {
  const accounts = await db.select().from(ledgerAccounts)
  const [snapshot] = await db.select().from(ledgerSnapshots).where(eq(ledgerSnapshots.month, month))
  const balances = snapshot ? await db.select().from(ledgerBalances).where(eq(ledgerBalances.snapshotId, snapshot.id)) : []
  const [prevSnap] = await db.select().from(ledgerSnapshots).where(lt(ledgerSnapshots.month, month)).orderBy(desc(ledgerSnapshots.month)).limit(1)
  const prevBalances = prevSnap ? await db.select().from(ledgerBalances).where(eq(ledgerBalances.snapshotId, prevSnap.id)) : []
  return buildMonthView({
    month,
    accounts,
    snapshot: snapshot ? { closedAt: snapshot.closedAt } : null,
    balances,
    previous: prevSnap ? { month: prevSnap.month, balances: prevBalances } : null,
  })
}
