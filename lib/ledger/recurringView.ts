import { recurringTotal } from './totals'

// The 固定支出 screen renders a RecurringView. It is built by a pure function from the stored rows, and the
// screen re-derives it on the client for optimistic edits, so both sides share one rule.

export const RECURRING_CATEGORIES = ['訂閱', '公益', '保險', '生產要素', '學習', '貸款還款'] as const

/** One stored row, plus the name of the loan account it is linked to. */
export type RecurringRow = {
  id: number
  name: string
  category: string
  amount: number
  payFrom: string | null
  accountId: number | null
  accountName: string | null
  startMonth: string // 'YYYY-MM-01'
  endMonth: string | null
}

/** An active row also says what it cost before its last change, and whether this month is its last. */
export type ActiveRow = RecurringRow & { previousAmount: number | null; endsThisMonth: boolean }
export type RecurringGroup = { category: string; subtotal: number; rows: ActiveRow[] }

export type RecurringView = {
  month: string
  total: number
  /** Every canonical category is listed even when empty, so each has an "add one" entry. */
  groups: RecurringGroup[]
  /** Ended before this month, most recent first. An old amount that a newer row replaced is history, not an ended item. */
  ended: RecurringRow[]
  /** No rows at all, active or ended. */
  empty: boolean
}

/** The 'YYYY-MM-01' month before `month`. */
export function monthBefore(month: string): string {
  const y = Number(month.slice(0, 4))
  const m = Number(month.slice(5, 7))
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`
}

export const isActive = (r: RecurringRow, month: string) => r.startMonth <= month && (r.endMonth === null || r.endMonth >= month)
const byName = (a: RecurringRow, b: RecurringRow) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id - b.id)
// Names are mostly Chinese, where code point order means nothing, so an active group lists the biggest payment first.
const byAmount = (a: RecurringRow, b: RecurringRow) => b.amount - a.amount || byName(a, b)

export function buildRecurringView(rows: RecurringRow[], month: string): RecurringView {
  const active = rows.filter((r) => isActive(r, month))
  const activeKeys = new Set(active.map((r) => `${r.category}\u0000${r.name}`))
  const before = rows.filter((r) => r.endMonth !== null && r.endMonth < month)

  // The newest earlier row with the same name and category is what an active row cost before it changed.
  const previousAmount = (r: RecurringRow) =>
    before
      .filter((o) => o.name === r.name && o.category === r.category && o.startMonth < r.startMonth)
      .sort((a, b) => (a.endMonth! < b.endMonth! ? 1 : -1))[0]?.amount ?? null

  const categories = [...RECURRING_CATEGORIES, ...new Set(rows.map((r) => r.category).filter((c) => !(RECURRING_CATEGORIES as readonly string[]).includes(c)))]
  const groups = categories.map((category) => {
    const inGroup = active
      .filter((r) => r.category === category)
      .sort(byAmount)
      .map((r) => ({ ...r, previousAmount: previousAmount(r), endsThisMonth: r.endMonth === month }))
    return { category, subtotal: inGroup.reduce((sum, r) => sum + r.amount, 0), rows: inGroup }
  })

  const ended = before
    .filter((r) => !activeKeys.has(`${r.category}\u0000${r.name}`))
    .sort((a, b) => (a.endMonth! < b.endMonth! ? 1 : a.endMonth! > b.endMonth! ? -1 : byName(a, b)))

  return { month, total: recurringTotal(active, month), groups, ended, empty: rows.length === 0 }
}

/** An edit the screen applies at once while the Server Action runs. */
export type RecurringEdit =
  | { type: 'amount'; id: number; amount: number }
  | { type: 'payFrom'; id: number; payFrom: string | null }
  | { type: 'end'; id: number; endMonth: string | null }
  | { type: 'add'; row: RecurringRow }

export function applyRecurringEdit(rows: RecurringRow[], edit: RecurringEdit): RecurringRow[] {
  if (edit.type === 'add') return [...rows, edit.row]
  return rows.map((r) => {
    if (r.id !== edit.id) return r
    if (edit.type === 'amount') return { ...r, amount: edit.amount }
    if (edit.type === 'payFrom') return { ...r, payFrom: edit.payFrom }
    return { ...r, endMonth: edit.endMonth }
  })
}
