export type Side = 'asset' | 'liability'

export type TotalsAccount = { id: number; side: Side; category: string }
export type TotalsBalance = { accountId: number; amount: number }

export type CategoryTotal = { side: Side; category: string; total: number }
export type MonthTotals = { assets: number; liabilities: number; net: number }
export type MonthSummary = MonthTotals & { byCategory: CategoryTotal[] }

// Sum one month's balance rows. A balance row for an archived account still counts, because
// archiving only hides the account from later months. Liabilities are stored positive.
export function summarizeMonth(balances: TotalsBalance[], accounts: TotalsAccount[]): MonthSummary {
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const categories = new Map<string, CategoryTotal>()
  let assets = 0
  let liabilities = 0
  for (const b of balances) {
    const account = byId.get(b.accountId)
    if (!account) throw new Error(`balance refers to unknown account ${b.accountId}`)
    if (account.side === 'asset') assets += b.amount
    else liabilities += b.amount
    const key = `${account.side}\u0000${account.category}`
    const entry = categories.get(key) ?? { side: account.side, category: account.category, total: 0 }
    entry.total += b.amount
    categories.set(key, entry)
  }
  const byCategory = [...categories.values()].sort(
    (x, y) => (x.side === y.side ? 0 : x.side === 'asset' ? -1 : 1) || (x.category < y.category ? -1 : x.category > y.category ? 1 : 0),
  )
  return { assets, liabilities, net: assets - liabilities, byCategory }
}

// The most recent snapshot strictly before `month`, not necessarily the previous calendar month.
// Months are 'YYYY-MM-01' strings, so string order is date order.
export function previousSnapshot<T extends { month: string }>(snapshots: T[], month: string): T | undefined {
  let best: T | undefined
  for (const s of snapshots) {
    if (s.month < month && (!best || s.month > best.month)) best = s
  }
  return best
}

// Change from the previous snapshot, or null when there is nothing earlier to compare with.
export function deltaFrom(current: MonthTotals, previous: MonthTotals | undefined): MonthTotals | null {
  if (!previous) return null
  return {
    assets: current.assets - previous.assets,
    liabilities: current.liabilities - previous.liabilities,
    net: current.net - previous.net,
  }
}

// One point per snapshot, oldest first. Months nobody recorded have no point.
export function trend(
  snapshots: { month: string; balances: TotalsBalance[] }[],
  accounts: TotalsAccount[],
): ({ month: string } & MonthTotals)[] {
  return snapshots
    .map((s) => {
      const { assets, liabilities, net } = summarizeMonth(s.balances, accounts)
      return { month: s.month, assets, liabilities, net }
    })
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0))
}

export type RecurringSpan = { amount: number; startMonth: string; endMonth: string | null }

// Monthly total owed: rows that started on or before `month` and have not ended before it.
export function recurringTotal(rows: RecurringSpan[], month: string): number {
  let total = 0
  for (const r of rows) {
    if (r.startMonth <= month && (r.endMonth === null || r.endMonth >= month)) total += r.amount
  }
  return total
}
