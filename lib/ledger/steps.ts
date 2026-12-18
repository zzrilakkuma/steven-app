import type { MonthView } from './monthView'
import type { Side } from './totals'

// The month-close screen walks three steps. The current step lives in the URL (?step=), so anything
// unknown must fall back to the first step.

export const STEPS = ['assets', 'liabilities', 'review'] as const
export type MonthStep = (typeof STEPS)[number]

/** One row per step: its label and its neighbours. Navigation reads this table and nothing else. */
export const STEP_INFO: Record<MonthStep, { label: string; prev: MonthStep | null; next: MonthStep | null }> = {
  assets: { label: '資產', prev: null, next: 'liabilities' },
  liabilities: { label: '負債', prev: 'assets', next: 'review' },
  review: { label: '看結果', prev: 'liabilities', next: null },
}

export function parseStep(raw: string | null | undefined): MonthStep {
  return STEPS.find((s) => s === raw) ?? 'assets'
}

export type SideSummary = { side: Side; total: number; delta: number | null; count: number; carried: number }

/** What a side panel shows in its header: total, change since last time, how many rows, how many still carried. */
export function sideSummary(view: MonthView, side: Side): SideSummary {
  const rows = view.groups.filter((g) => g.side === side).flatMap((g) => g.rows)
  const key = side === 'asset' ? 'assets' : 'liabilities'
  return {
    side,
    total: view.totals[key],
    delta: view.delta ? view.delta[key] : null,
    count: rows.length,
    carried: rows.filter((r) => r.state === 'carried').length,
  }
}
