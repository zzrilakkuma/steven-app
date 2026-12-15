import { and, eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerAccounts, ledgerRecurring } from '@/db/schema'
import { AMOUNT_MAX, NAME_MAX } from './limits'
import { monthBefore, type RecurringRow } from './recurringView'

// The writes behind the 固定支出 screen (spec section 10). Each one runs in a transaction, returns what it
// replaced, and has a restore function that puts that back. Months are 'YYYY-MM-01' strings.
//
// Rows are never deleted by an action. The one exception is an undo: it removes the row its own action just
// inserted (a new row after an amount change, or an added row), which puts the table back as it was.

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Stored = typeof ledgerRecurring.$inferSelect

function checkAmount(amount: number) {
  if (!Number.isInteger(amount) || amount < 0 || amount > AMOUNT_MAX) throw new Error('amount must be an integer from 0 to 2,000,000,000')
}

function cleanText(v: string | null, what: string, required: boolean): string | null {
  const t = v?.trim() ?? ''
  if (t === '') {
    if (required) throw new Error(`${what} is required`)
    return null
  }
  if ([...t].length > NAME_MAX) throw new Error(`${what} longer than ${NAME_MAX} characters`)
  return t
}

const isActive = (r: Stored, month: string) => r.startMonth <= month && (r.endMonth === null || r.endMonth >= month)

async function lockRow(tx: Tx, id: number): Promise<Stored> {
  const [row] = await tx.select().from(ledgerRecurring).where(eq(ledgerRecurring.id, id)).for('update')
  if (!row) throw new Error(`no recurring row ${id}`)
  return row
}

/** Every row, with the name of the loan account it is linked to. */
export async function loadRecurringRows(db: Db): Promise<RecurringRow[]> {
  const rows = await db
    .select({ r: ledgerRecurring, accountName: ledgerAccounts.name })
    .from(ledgerRecurring)
    .leftJoin(ledgerAccounts, eq(ledgerAccounts.id, ledgerRecurring.accountId))
  return rows.map(({ r, accountName }) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    amount: r.amount,
    payFrom: r.payFrom,
    accountId: r.accountId,
    accountName,
    startMonth: r.startMonth,
    endMonth: r.endMonth,
  }))
}

/**
 * What an amount change replaced. A row that started this month is changed in place. An older row is ended the
 * month before and a new row starts this month, so the history keeps what was paid until now.
 */
export type AmountUndo = { kind: 'inPlace'; amount: number } | { kind: 'split'; newId: number; endMonth: string | null }

export async function changeAmount(db: Db, month: string, id: number, amount: number): Promise<AmountUndo> {
  checkAmount(amount)
  return db.transaction(async (tx) => {
    const row = await lockRow(tx, id)
    if (!isActive(row, month)) throw new Error('row is not active this month')
    if (row.startMonth === month) {
      await tx.update(ledgerRecurring).set({ amount }).where(eq(ledgerRecurring.id, id))
      return { kind: 'inPlace', amount: row.amount }
    }
    await tx.update(ledgerRecurring).set({ endMonth: monthBefore(month) }).where(eq(ledgerRecurring.id, id))
    // (name, start_month) is unique: if this month already has a row of that name the insert throws and nothing is kept.
    const [created] = await tx
      .insert(ledgerRecurring)
      .values({
        name: row.name,
        category: row.category,
        amount,
        payFrom: row.payFrom,
        accountId: row.accountId,
        startMonth: month,
        endMonth: row.endMonth,
        note: row.note,
      })
      .returning({ id: ledgerRecurring.id })
    return { kind: 'split', newId: created.id, endMonth: row.endMonth }
  })
}

/** Undo for changeAmount. */
export function restoreAmount(db: Db, id: number, undo: AmountUndo): Promise<void> {
  return db.transaction(async (tx) => {
    if (undo.kind === 'inPlace') {
      checkAmount(undo.amount)
      await lockRow(tx, id)
      await tx.update(ledgerRecurring).set({ amount: undo.amount }).where(eq(ledgerRecurring.id, id))
      return
    }
    await lockRow(tx, id)
    await tx.delete(ledgerRecurring).where(eq(ledgerRecurring.id, undo.newId))
    await tx.update(ledgerRecurring).set({ endMonth: undo.endMonth }).where(eq(ledgerRecurring.id, id))
  })
}

/** Change the pay-from account of a row. Returns the account it had. */
export async function changePayFrom(db: Db, id: number, payFrom: string | null): Promise<string | null> {
  const next = cleanText(payFrom, 'pay-from account', false)
  return db.transaction(async (tx) => {
    const row = await lockRow(tx, id)
    await tx.update(ledgerRecurring).set({ payFrom: next }).where(eq(ledgerRecurring.id, id))
    return row.payFrom
  })
}

/** Undo for changePayFrom. */
export async function restorePayFrom(db: Db, id: number, prev: string | null): Promise<void> {
  const payFrom = cleanText(prev, 'pay-from account', false)
  return db.transaction(async (tx) => {
    await lockRow(tx, id)
    await tx.update(ledgerRecurring).set({ payFrom }).where(eq(ledgerRecurring.id, id))
  })
}

/**
 * 「不付了」 writes this month as the end month: it is the last month the row counts, so this month's total stays
 * and the row moves to the ended group next month. 「還是要付」 clears it again. Returns the end month it had.
 */
export async function setEndMonth(db: Db, month: string, id: number, endMonth: string | null): Promise<string | null> {
  if (endMonth !== null && endMonth !== month) throw new Error('end month must be this month or empty')
  return db.transaction(async (tx) => {
    const row = await lockRow(tx, id)
    if (!isActive(row, month)) throw new Error('row is not active this month')
    await tx.update(ledgerRecurring).set({ endMonth }).where(eq(ledgerRecurring.id, id))
    return row.endMonth
  })
}

/** Undo for setEndMonth. */
export function restoreEndMonth(db: Db, id: number, prev: string | null): Promise<void> {
  return db.transaction(async (tx) => {
    await lockRow(tx, id)
    await tx.update(ledgerRecurring).set({ endMonth: prev }).where(eq(ledgerRecurring.id, id))
  })
}

/** 「加一個」: a new row that starts this month, in the category of the group it was added in. */
export async function addRecurring(
  db: Db,
  month: string,
  input: { category: string; name: string; amount: number; payFrom: string | null },
): Promise<number> {
  const name = cleanText(input.name, 'name', true)!
  const category = cleanText(input.category, 'category', true)!
  const payFrom = cleanText(input.payFrom, 'pay-from account', false)
  checkAmount(input.amount)
  const [created] = await db
    .insert(ledgerRecurring)
    .values({ name, category, amount: input.amount, payFrom, startMonth: month, endMonth: null })
    .returning({ id: ledgerRecurring.id })
  return created.id
}

/** Undo for addRecurring: takes out the row that action inserted, and only that. */
export async function restoreAddedRecurring(db: Db, month: string, id: number): Promise<void> {
  await db.delete(ledgerRecurring).where(and(eq(ledgerRecurring.id, id), eq(ledgerRecurring.startMonth, month)))
}
