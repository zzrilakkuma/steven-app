import { isActive, type RecurringRow } from './recurringView'

// The 固定支出花在哪 chart on the month-close screen: this month's fixed payments by category, next to the
// previous recorded month's.

export type SpendingRow = {
  category: string
  amount: number
  /** 0..1 of the month's total. */
  share: number
  delta: number | null
  previousAmount: number | null
}
export type SpendingView = {
  month: string
  total: number
  previous: { month: string; total: number } | null
  rows: SpendingRow[]
}

// The import filed rent and dental payments under 訂閱. The chart shows them under what they pay for.
// Display only: the stored rows stay as they are.
const RECLASSIFIED_FROM = '訂閱'
const RECLASSIFY = [
  { category: '居住', words: ['房租', '租金'] },
  { category: '醫療', words: ['牙套', '牙醫', '診所', '醫療'] },
]

function chartCategory(r: RecurringRow): string {
  if (r.category !== RECLASSIFIED_FROM) return r.category
  return RECLASSIFY.find((c) => c.words.some((w) => r.name.includes(w)))?.category ?? r.category
}

function monthByCategory(rows: RecurringRow[], month: string) {
  const byCategory = new Map<string, number>()
  let total = 0
  for (const r of rows) {
    if (!isActive(r, month)) continue
    const category = chartCategory(r)
    byCategory.set(category, (byCategory.get(category) ?? 0) + r.amount)
    total += r.amount
  }
  return { total, byCategory }
}

export function buildSpendingView(rows: RecurringRow[], month: string, previousMonth: string | null): SpendingView {
  const now = monthByCategory(rows, month)
  const before = previousMonth === null ? null : monthByCategory(rows, previousMonth)

  const categories = new Set([...now.byCategory.keys(), ...(before?.byCategory.keys() ?? [])])
  const chartRows = [...categories]
    .map((category): SpendingRow => {
      const amount = now.byCategory.get(category) ?? 0
      const previousAmount = before ? (before.byCategory.get(category) ?? 0) : null
      return {
        category,
        amount,
        share: now.total === 0 ? 0 : amount / now.total,
        delta: previousAmount === null ? null : amount - previousAmount,
        previousAmount,
      }
    })
    .filter((r) => r.amount > 0 || (r.previousAmount ?? 0) > 0)
    .sort((a, b) => b.amount - a.amount || (b.previousAmount ?? 0) - (a.previousAmount ?? 0))

  return {
    month,
    total: now.total,
    previous: previousMonth === null || !before ? null : { month: previousMonth, total: before.total },
    rows: chartRows,
  }
}

export function percentLabel(share: number): string {
  const percent = Math.round(share * 100)
  return percent === 0 && share > 0 ? '不到 1%' : `${percent}%`
}
