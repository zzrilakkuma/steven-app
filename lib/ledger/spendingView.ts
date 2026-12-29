import { isActive, type RecurringRow } from './recurringView'

// The 固定支出花在哪 chart on the month-close screen: this month's fixed payments by category, next to the
// previous recorded month's.

type Compared = {
  amount: number
  delta: number | null
  previousAmount: number | null
}
/** One fixed payment inside a category. Payments of the same name count as one. */
export type SpendingItem = Compared & { name: string }
export type SpendingRow = Compared & {
  category: string
  /** 0..1 of the month's total. */
  share: number
  items: SpendingItem[]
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

type AmountsByName = Map<string, number>

function monthByCategory(rows: RecurringRow[], month: string): Map<string, AmountsByName> {
  const byCategory = new Map<string, AmountsByName>()
  for (const r of rows) {
    if (!isActive(r, month)) continue
    const category = chartCategory(r)
    const byName = byCategory.get(category) ?? new Map<string, number>()
    byName.set(r.name, (byName.get(r.name) ?? 0) + r.amount)
    byCategory.set(category, byName)
  }
  return byCategory
}

const sum = (amounts: Iterable<number>) => [...amounts].reduce((a, b) => a + b, 0)

const compared = (amount: number, previousAmount: number | null): Compared => ({
  amount,
  delta: previousAmount === null ? null : amount - previousAmount,
  previousAmount,
})

/** Nothing to pay in either month is left out. Biggest first, so what stopped comes after what is still paid. */
const listed = <T extends Compared>(list: T[]): T[] =>
  list
    .filter((c) => c.amount > 0 || (c.previousAmount ?? 0) > 0)
    .sort((a, b) => b.amount - a.amount || (b.previousAmount ?? 0) - (a.previousAmount ?? 0))

export function buildSpendingView(rows: RecurringRow[], month: string, previousMonth: string | null): SpendingView {
  const now = monthByCategory(rows, month)
  const before = previousMonth === null ? null : monthByCategory(rows, previousMonth)
  const totalOf = (m: Map<string, AmountsByName>) => sum([...m.values()].flatMap((names) => [...names.values()]))
  const total = totalOf(now)

  const chartRows = [...new Set([...now.keys(), ...(before?.keys() ?? [])])].map((category): SpendingRow => {
    const names: AmountsByName = now.get(category) ?? new Map()
    const namesBefore: AmountsByName | null = before && (before.get(category) ?? new Map())
    const amount = sum(names.values())
    return {
      category,
      ...compared(amount, namesBefore && sum(namesBefore.values())),
      share: total === 0 ? 0 : amount / total,
      items: listed(
        [...new Set([...names.keys(), ...(namesBefore?.keys() ?? [])])].map((name) => ({
          name,
          ...compared(names.get(name) ?? 0, namesBefore && (namesBefore.get(name) ?? 0)),
        })),
      ),
    }
  })

  return {
    month,
    total,
    previous: previousMonth === null || !before ? null : { month: previousMonth, total: totalOf(before) },
    rows: listed(chartRows),
  }
}

export function percentLabel(share: number): string {
  const percent = Math.round(share * 100)
  return percent === 0 && share > 0 ? '不到 1%' : `${percent}%`
}
