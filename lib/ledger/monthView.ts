import { taipeiDate } from '@/lib/time'
import type { AccountDetails } from './accountDetails'
import { deltaFrom, summarizeMonth, type MonthTotals, type Side } from './totals'

// The month-close screen renders a MonthView and nothing else. It is built by a pure function from what
// the database holds, and the same shape is re-derived on the client for optimistic edits.

export const ASSET_CATEGORIES = ['現金', '投資', '應收帳款', '加密貨幣', '其他'] as const
export const LIABILITY_CATEGORIES = ['貸款', '分期', '借款', '其他'] as const
const CANONICAL: Record<Side, readonly string[]> = { asset: ASSET_CATEGORIES, liability: LIABILITY_CATEGORIES }

/** carried: prefilled from the previous snapshot, or stored with confirmedAt null. confirmed: Steven has seen it. */
export type RowState = 'carried' | 'confirmed'

export type MonthRow = {
  accountId: number
  name: string
  amount: number
  note: string | null
  state: RowState
  /** What this account held in the snapshot before this month; null when it was not in it. */
  previousAmount: number | null
  /** Account-level, same in every month: where to look the balance up, and a loan's original amount and schedule. */
  lookupUrl: string | null
  originalAmount: number | null
  termMonths: number | null
  firstPaymentMonth: string | null
}
export type MonthGroup = { side: Side; category: string; subtotal: number; rows: MonthRow[] }

export type MonthView = {
  month: string // 'YYYY-MM-01'
  closed: boolean
  /** Taipei date ('YYYY-MM-DD') the month was closed, null while open. Always equals `closed`. */
  closedOn: string | null
  previous: { month: string; totals: MonthTotals } | null
  totals: MonthTotals
  delta: MonthTotals | null
  /** Every canonical category is listed even when empty, so each has an "add one" entry. */
  groups: MonthGroup[]
  /** No rows at all: nothing stored and nothing to carry over. */
  empty: boolean
}

export type ViewAccount = {
  id: number
  side: Side
  category: string
  name: string
  sortOrder: number
  archivedAt: Date | null
  lookupUrl: string | null
  originalAmount: number | null
  termMonths: number | null
  firstPaymentMonth: string | null
}
export type ViewBalance = { accountId: number; amount: number; note: string | null; confirmedAt: Date | null }

export type MonthInput = {
  month: string
  accounts: ViewAccount[]
  /** The target month's snapshot, or null when nothing is stored yet. */
  snapshot: { closedAt: Date | null } | null
  /** That snapshot's balance rows (empty when there is no snapshot). */
  balances: ViewBalance[]
  /** The latest snapshot strictly before `month`, if any. */
  previous: { month: string; balances: ViewBalance[] } | null
}

type Draft = { month: string; closedOn: string | null; previous: MonthView['previous']; groups: Pick<MonthGroup, 'side' | 'category' | 'rows'>[] }

// Totals and subtotals come from totals.ts so the screen and the import check share one rule.
function derive(d: Draft): MonthView {
  const balances = d.groups.flatMap((g) => g.rows.map((r) => ({ accountId: r.accountId, amount: r.amount })))
  const accounts = d.groups.flatMap((g) => g.rows.map((r) => ({ id: r.accountId, side: g.side, category: g.category })))
  const summary = summarizeMonth(balances, accounts)
  const totals = { assets: summary.assets, liabilities: summary.liabilities, net: summary.net }
  const subtotal = (side: Side, category: string) => summary.byCategory.find((c) => c.side === side && c.category === category)?.total ?? 0
  return {
    month: d.month,
    closed: d.closedOn !== null,
    closedOn: d.closedOn,
    previous: d.previous,
    totals,
    delta: deltaFrom(totals, d.previous?.totals),
    groups: d.groups.map((g) => ({ ...g, subtotal: subtotal(g.side, g.category) })),
    empty: d.groups.every((g) => g.rows.length === 0),
  }
}

const accountDetails = (a: ViewAccount): AccountDetails => ({
  lookupUrl: a.lookupUrl,
  originalAmount: a.originalAmount,
  termMonths: a.termMonths,
  firstPaymentMonth: a.firstPaymentMonth,
})

export function buildMonthView(input: MonthInput): MonthView {
  const byId = new Map(input.accounts.map((a) => [a.id, a]))
  const account = (id: number) => {
    const a = byId.get(id)
    if (!a) throw new Error(`balance refers to unknown account ${id}`)
    return a
  }

  // Stored month: every balance row, archived accounts included (a past month still lists them).
  // Nothing stored: the previous snapshot's rows for accounts that are still active, all carried.
  const source = input.snapshot
    ? input.balances.map((b) => ({ b, state: (b.confirmedAt ? 'confirmed' : 'carried') as RowState }))
    : (input.previous?.balances ?? [])
        .filter((b) => account(b.accountId).archivedAt === null)
        .map((b) => ({ b, state: 'carried' as RowState }))

  const before = new Map((input.previous?.balances ?? []).map((b) => [b.accountId, b.amount]))
  const rowsBy = new Map<string, { sort: number; id: number; row: MonthRow }[]>()
  for (const { b, state } of source) {
    const a = account(b.accountId)
    const key = `${a.side}\u0000${a.category}`
    const list = rowsBy.get(key) ?? []
    list.push({ sort: a.sortOrder, id: a.id, row: { accountId: a.id, name: a.name, amount: b.amount, note: b.note, state, previousAmount: before.get(a.id) ?? null, ...accountDetails(a) } })
    rowsBy.set(key, list)
  }

  const groups: Draft['groups'] = []
  for (const side of ['asset', 'liability'] as const) {
    const extras = [...rowsBy.keys()]
      .filter((k) => k.startsWith(`${side}\u0000`))
      .map((k) => k.slice(side.length + 1))
      .filter((c) => !CANONICAL[side].includes(c))
    for (const category of [...CANONICAL[side], ...extras]) {
      const rows = (rowsBy.get(`${side}\u0000${category}`) ?? []).sort((x, y) => x.sort - y.sort || x.id - y.id).map((x) => x.row)
      groups.push({ side, category, rows })
    }
  }

  let previous: MonthView['previous'] = null
  if (input.previous) {
    const s = summarizeMonth(input.previous.balances, input.accounts)
    previous = { month: input.previous.month, totals: { assets: s.assets, liabilities: s.liabilities, net: s.net } }
  }

  return derive({ month: input.month, closedOn: input.snapshot?.closedAt ? taipeiDate(input.snapshot.closedAt) : null, previous, groups })
}

const LOAN_CATEGORY = '貸款'

/**
 * How much more a loan owes than the month before, while the month is still open; null when there is nothing to ask.
 * A loan is paid down, so a higher balance is either more borrowed or a mistyped amount. One that starts from
 * nothing is a new loan.
 */
export function loanRise(view: Pick<MonthView, 'closed'>, group: Pick<MonthGroup, 'side' | 'category'>, row: MonthRow): number | null {
  if (view.closed || group.side !== 'liability' || group.category !== LOAN_CATEGORY) return null
  if (row.previousAmount === null || row.previousAmount === 0 || row.amount <= row.previousAmount) return null
  return row.amount - row.previousAmount
}

/** An edit the screen applies at once while the Server Action runs. */
export type MonthEdit =
  | { type: 'amount'; accountId: number; amount: number; note: string | null }
  | { type: 'unchanged'; accountId: number }
  | ({ type: 'details'; accountId: number } & AccountDetails)
  | { type: 'remove'; accountId: number }
  | { type: 'close'; on: string }

export function applyEdit(view: MonthView, edit: MonthEdit): MonthView {
  if (edit.type === 'close') return { ...view, closed: true, closedOn: edit.on }
  const groups = view.groups.map((g) => {
    if (!g.rows.some((r) => r.accountId === edit.accountId)) return g
    const rows =
      edit.type === 'remove'
        ? g.rows.filter((r) => r.accountId !== edit.accountId)
        : g.rows.map((r) =>
            r.accountId !== edit.accountId
              ? r
              : edit.type === 'amount'
                ? { ...r, amount: edit.amount, note: edit.note, state: 'confirmed' as const }
                : edit.type === 'details'
                  ? { ...r, lookupUrl: edit.lookupUrl, originalAmount: edit.originalAmount, termMonths: edit.termMonths, firstPaymentMonth: edit.firstPaymentMonth }
                  : { ...r, state: 'confirmed' as const },
          )
    return { ...g, rows }
  })
  return derive({ month: view.month, closedOn: view.closedOn, previous: view.previous, groups })
}
