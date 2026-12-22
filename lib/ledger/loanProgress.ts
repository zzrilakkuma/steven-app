import { monthLabel } from './format'
import { monthIndex } from './trendView'

// 還款進度 for one loan row. Only what Steven typed in is used: nothing is guessed from the payment amount or a rate.

export const TERM_MAX = 600 // 50 years of monthly installments

/** What a loan needs for its progress. Months are 'YYYY-MM-01'. */
export type LoanTerms = {
  /** This month's balance. */
  amount: number
  originalAmount: number | null
  termMonths: number | null
  firstPaymentMonth: string | null
}

export type LoanProgress = {
  /** Whole percent of the original amount paid back, 0–100; null without an original amount. */
  paidPercent: number | null
  /** Installments due in `month` and after; null without a term and a first month. */
  remaining: number | null
  /** Month of the last installment; null without a term and a first month. */
  payoffMonth: string | null
  /** The balance is 0. */
  paidOff: boolean
}

function addMonths(month: string, n: number): string {
  const i = monthIndex(month) + n
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`
}

/** Progress as of `month`, the month being closed. */
export function loanProgress(loan: LoanTerms, month: string): LoanProgress {
  const { amount, originalAmount, termMonths, firstPaymentMonth } = loan
  const paidPercent =
    originalAmount === null || originalAmount <= 0
      ? null
      : amount === 0
        ? 100
        : Math.max(0, Math.floor(((originalAmount - amount) / originalAmount) * 100))
  if (termMonths === null || firstPaymentMonth === null) return { paidPercent, remaining: null, payoffMonth: null, paidOff: amount === 0 }
  const elapsed = monthIndex(month) - monthIndex(firstPaymentMonth)
  return {
    paidPercent,
    remaining: Math.min(termMonths, Math.max(0, termMonths - elapsed)),
    payoffMonth: addMonths(firstPaymentMonth, termMonths - 1),
    paidOff: amount === 0,
  }
}

/** Liability groups whose rows are paid back in installments. */
const INSTALLMENT_CATEGORIES = ['貸款', '分期']

/** Which rows carry the 還款進度 line: every loan and installment row, and any other liability once a schedule or original amount is filled in. */
export function showsProgress(group: { side: string; category: string }, row: { originalAmount: number | null; termMonths: number | null }): boolean {
  if (group.side !== 'liability') return false
  return INSTALLMENT_CATEGORIES.includes(group.category) || row.originalAmount !== null || row.termMonths !== null
}

/** The three things Steven types in for a loan. */
export type LoanField = 'originalAmount' | 'termMonths' | 'firstPaymentMonth'

/** One of the three cells under a loan: what it says, and the field a tap leads to. `value` null reads 待填, never a guess. */
export type LoanCell = { field: LoanField; label: string; value: string | null }

/**
 * The three cells, always in the same places. Each names the field to fill in until its answer can be worked out,
 * then gives the answer: 原貸金額 → 已還, 總共幾期 → 剩下, 第一期 → 還清. None once the loan is paid off.
 */
export function loanCells(loan: LoanTerms, month: string): LoanCell[] {
  const p = loanProgress(loan, month)
  if (p.paidOff) return []
  const paid: LoanCell =
    p.paidPercent === null
      ? { field: 'originalAmount', label: '原貸金額', value: null }
      : { field: 'originalAmount', label: '已還', value: `${p.paidPercent}%` }
  if (p.remaining !== null && p.payoffMonth !== null) {
    return [paid, { field: 'termMonths', label: '剩下', value: `${p.remaining} 期` }, { field: 'firstPaymentMonth', label: '還清', value: monthLabel(p.payoffMonth) }]
  }
  return [
    paid,
    { field: 'termMonths', label: '總共幾期', value: loan.termMonths === null ? null : `${loan.termMonths} 期` },
    { field: 'firstPaymentMonth', label: '第一期', value: loan.firstPaymentMonth === null ? null : monthLabel(loan.firstPaymentMonth) },
  ]
}

/** 輸入框的字 → 期數：1 到 600 的整數；空的是 null，不對的是 undefined。 */
export function parseTerm(text: string): number | null | undefined {
  const t = text.trim()
  if (t === '') return null
  if (!/^\d{1,3}$/.test(t)) return undefined
  const n = Number(t)
  return n >= 1 && n <= TERM_MAX ? n : undefined
}

/** `<input type="month">` 的值 'YYYY-MM' → 'YYYY-MM-01'；空的是 null，不對的是 undefined。 */
export function parseFirstMonth(text: string): string | null | undefined {
  const t = text.trim()
  if (t === '') return null
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(t) ? `${t}-01` : undefined
}

export const isTerm = (v: unknown): v is number | null => v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= TERM_MAX)
export const isFirstMonth = (v: unknown): v is string | null => v === null || (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v))
