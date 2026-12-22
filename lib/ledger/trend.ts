import { isNotNull } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots } from '@/db/schema'
import { buildPayoffView, type PayoffView } from './payoffView'
import { buildTrendView, type TrendView } from './trendView'
import { taipeiDate } from '@/lib/time'
import { trend } from './totals'

/**
 * Read every snapshot's totals. A snapshot with no balance rows records nothing, so it gets no point
 * (it would draw as a net worth of 0).
 */
export async function loadTrendView(db: Db): Promise<TrendView> {
  const [accounts, snapshots, balances] = await Promise.all([
    db.select().from(ledgerAccounts),
    db.select().from(ledgerSnapshots),
    db.select().from(ledgerBalances),
  ])
  const bySnapshot = new Map<number, { accountId: number; amount: number }[]>()
  for (const b of balances) bySnapshot.set(b.snapshotId, [...(bySnapshot.get(b.snapshotId) ?? []), b])
  const recorded = snapshots
    .filter((s) => bySnapshot.has(s.id))
    .map((s) => ({ month: s.month, balances: bySnapshot.get(s.id)! }))
  const closedOn = new Map(snapshots.map((s) => [s.month, s.closedAt ? taipeiDate(s.closedAt) : null]))
  return buildTrendView(trend(recorded, accounts).map((t) => ({ ...t, closedOn: closedOn.get(t.month) ?? null })))
}

/** Read what the 貸款還完 chart needs. Months not closed yet are left out: their amounts may still be last month's. */
export async function loadPayoffView(db: Db): Promise<PayoffView | null> {
  const [accounts, snapshots, balances, recurring] = await Promise.all([
    db.select().from(ledgerAccounts),
    db.select().from(ledgerSnapshots).where(isNotNull(ledgerSnapshots.closedAt)),
    db.select().from(ledgerBalances),
    db.select().from(ledgerRecurring).where(isNotNull(ledgerRecurring.accountId)),
  ])
  const closedMonths = snapshots.map((s) => ({ month: s.month, balances: balances.filter((b) => b.snapshotId === s.id) })).filter((m) => m.balances.length > 0)
  return buildPayoffView({ accounts, closedMonths, recurring })
}
