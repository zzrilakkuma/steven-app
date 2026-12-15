import { sql } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots } from '@/db/schema'
import type { ImportPlan } from './import'

function chunks<T>(rows: T[], size = 500): T[][] {
  const out: T[][] = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}

// One transaction, upserts only: re-running the same CSVs leaves the same rows.
export async function writePlan(db: Pick<Db, 'transaction'>, plan: ImportPlan) {
  const now = new Date()
  await db.transaction(async (tx) => {
    const accountIds = new Map<string, number>()
    for (const batch of chunks(plan.accounts)) {
      const rows = await tx
        .insert(ledgerAccounts)
        .values(batch.map((a) => ({ side: a.side, category: a.category, name: a.name, sortOrder: a.sortOrder, archivedAt: a.archived ? now : null })))
        .onConflictDoUpdate({
          target: [ledgerAccounts.side, ledgerAccounts.name],
          set: { category: sql`excluded.category`, sortOrder: sql`excluded.sort_order` },
        })
        .returning({ id: ledgerAccounts.id, side: ledgerAccounts.side, name: ledgerAccounts.name })
      for (const r of rows) accountIds.set(`${r.side}\u0000${r.name}`, r.id)
    }

    const snapshotIds = new Map<string, number>()
    const snapshotRows = await tx
      .insert(ledgerSnapshots)
      .values(plan.snapshots.map((s) => ({ month: s.month, note: s.note, closedAt: now })))
      .onConflictDoUpdate({ target: ledgerSnapshots.month, set: { note: sql`excluded.note` } })
      .returning({ id: ledgerSnapshots.id, month: ledgerSnapshots.month })
    for (const r of snapshotRows) snapshotIds.set(r.month, r.id)

    for (const batch of chunks(plan.balances)) {
      await tx
        .insert(ledgerBalances)
        .values(
          batch.map((b) => ({
            snapshotId: snapshotIds.get(b.month)!,
            accountId: accountIds.get(`${b.side}\u0000${b.name}`)!,
            amount: b.amount,
            note: b.note,
            confirmedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: [ledgerBalances.snapshotId, ledgerBalances.accountId],
          set: {
            amount: sql`excluded.amount`,
            note: sql`excluded.note`,
            confirmedAt: sql`coalesce(${ledgerBalances.confirmedAt}, excluded.confirmed_at)`,
          },
        })
    }

    for (const batch of chunks(plan.recurring)) {
      await tx
        .insert(ledgerRecurring)
        .values(
          batch.map((r) => ({
            name: r.name,
            category: r.category,
            amount: r.amount,
            payFrom: r.payFrom,
            accountId: r.accountName === null ? null : accountIds.get(`liability\u0000${r.accountName}`)!,
            startMonth: r.startMonth,
            endMonth: r.endMonth,
            note: r.note,
          })),
        )
        .onConflictDoUpdate({
          target: [ledgerRecurring.name, ledgerRecurring.startMonth],
          set: {
            category: sql`excluded.category`,
            amount: sql`excluded.amount`,
            payFrom: sql`excluded.pay_from`,
            accountId: sql`excluded.account_id`,
            endMonth: sql`excluded.end_month`,
            note: sql`excluded.note`,
          },
        })
    }
  })
}
