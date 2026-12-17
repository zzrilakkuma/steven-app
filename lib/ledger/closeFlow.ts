import type { MonthView } from './monthView'
import type { Side } from './totals'

// The month-close flow (/ledger/close) walks the same month as 「這個月」 in four steps. This file holds what the
// flow knows that the single screen does not: the step order, and which rows nobody has looked at yet.

export const FLOW_STEPS = [
  { key: 'assets', label: '資產' },
  { key: 'liabilities', label: '負債' },
  { key: 'monthly', label: '固定支出' },
  { key: 'summary', label: '總結' },
] as const

export type FlowStep = (typeof FLOW_STEPS)[number]['key']

const KEYS: readonly string[] = FLOW_STEPS.map((s) => s.key)

/** 網址 ?step=… → 步驟。沒寫或亂寫都從第一步開始。 */
export function parseStep(raw: string | undefined): FlowStep {
  return raw !== undefined && KEYS.includes(raw) ? (raw as FlowStep) : 'assets'
}

/** 第一步不帶 query，網址就是入口的網址。 */
export function stepHref(step: FlowStep): string {
  return step === 'assets' ? '/ledger/close' : `/ledger/close?step=${step}`
}

export function stepIndex(step: FlowStep): number {
  return KEYS.indexOf(step)
}

type StepInfo = (typeof FLOW_STEPS)[number]

/** 上一步和下一步；頭尾沒有的那邊是 null。 */
export function neighbours(step: FlowStep): { prev: StepInfo | null; next: StepInfo | null } {
  const i = stepIndex(step)
  return { prev: FLOW_STEPS[i - 1] ?? null, next: FLOW_STEPS[i + 1] ?? null }
}

export const STEP_SIDE: Record<'assets' | 'liabilities', Side> = { assets: 'asset', liabilities: 'liability' }

export type CarriedRow = { accountId: number; name: string; amount: number; side: Side; category: string }

/** 還標著「沿用上月」的列，照畫面上的順序。結帳不擋它們，總結那一步只是列出來。 */
export function carriedRows(view: MonthView): CarriedRow[] {
  return view.groups.flatMap((g) =>
    g.rows.filter((r) => r.state === 'carried').map((r) => ({ accountId: r.accountId, name: r.name, amount: r.amount, side: g.side, category: g.category })),
  )
}
