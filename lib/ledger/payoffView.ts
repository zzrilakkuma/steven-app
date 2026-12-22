import { formatAmount, monthLabel } from './format'
import { currentBorrowing, estimatePayoff, type Estimate, type LoanPoint } from './payoff'
import type { Side } from './totals'
import { monthIndex } from './trendView'

// The 貸款還完 chart renders a PayoffView and nothing else: one line for all loans together, one for each loan.

const LOAN_CATEGORY = '貸款'

export type PayoffLine = {
  key: string
  name: string
  /** Still owed at the last closed month. */
  balance: number
  /** Recorded at each month close, oldest first. */
  history: LoanPoint[]
  /** One point a month from there down to 0; empty when there is no estimate. */
  forecast: LoanPoint[]
  /** The answer, in a few words. */
  headline: string
  note: string
  /** What the estimate rests on; null when there is none. */
  how: string | null
  /** The answer at the end of a list row. */
  when: string
}
export type PayoffView = { total: PayoffLine; loans: PayoffLine[] }

export type PayoffAccount = {
  id: number
  side: Side
  category: string
  name: string
  sortOrder: number
  termMonths: number | null
  firstPaymentMonth: string | null
}
export type PayoffInput = {
  accounts: PayoffAccount[]
  /** Closed months only: an open one may still hold last month's amounts. Any order. */
  closedMonths: { month: string; balances: { accountId: number; amount: number }[] }[]
  /** 固定支出 rows; the ones tied to a loan account give its payment. */
  recurring: { accountId: number | null; amount: number; startMonth: string; endMonth: string | null }[]
}

/** 70 → 「約 5 年 10 個月」 */
export function durationLabel(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return ['約', years > 0 ? `${years} 年` : null, rest > 0 || years === 0 ? `${rest} 個月` : null].filter(Boolean).join(' ')
}

type Answer = Pick<PayoffLine, 'headline' | 'note' | 'when'>
const NOT_YET = '還估不出來'

const left = (balance: number) => `還剩 ${formatAmount(balance)}`
const moreMonths = (needed: number) => `再結 ${needed} 個月就能估`
const payoffAnswer = (balance: number, payoffMonth: string, asOf: string): Answer => ({
  headline: `大概 ${monthLabel(payoffMonth)} 還完`,
  note: `${left(balance)}・${durationLabel(monthIndex(payoffMonth) - monthIndex(asOf))}`,
  when: monthLabel(payoffMonth),
})
const shortAnswer = (balance: number, needed: number): Answer => ({ headline: '資料還不夠', note: `${left(balance)}・${moreMonths(needed)}`, when: `再結 ${needed} 個月` })

function loanAnswer(balance: number, e: Estimate, asOf: string): Answer {
  switch (e.status) {
    case 'paid':
      return { headline: '還清了', note: left(0), when: '還清了' }
    case 'short':
      return shortAnswer(balance, e.needed)
    case 'stalled':
      return { headline: NOT_YET, note: `${left(balance)}・餘額最近沒有在減少`, when: '沒有減少' }
    case 'estimated':
      return payoffAnswer(balance, e.payoffMonth, asOf)
  }
}

function loanHow(e: Estimate): string | null {
  if (e.status !== 'estimated') return null
  const n = formatAmount(e.monthly)
  return { terms: '照填的期數估', payment: `照每月還 ${n} 估`, pace: `照最近平均每月少 ${n} 估` }[e.basis]
}

type Loan = { name: string; balance: number; estimate: Estimate }

function totalAnswer(loans: Loan[], balance: number, asOf: string): Answer {
  const months = loans.flatMap((l) => (l.estimate.status === 'estimated' ? [l.estimate.payoffMonth] : [])).sort()
  const latest = months.at(-1)
  const short = loans.flatMap((l) => (l.estimate.status === 'short' ? [{ name: l.name, needed: l.estimate.needed }] : []))
  const stalled = loans.filter((l) => l.estimate.status === 'stalled').map((l) => l.name)
  if (latest && short.length + stalled.length === 0) return payoffAnswer(balance, latest, asOf)

  const needed = Math.max(0, ...short.map((s) => s.needed))
  if (!latest && stalled.length === 0) return shortAnswer(balance, needed)
  const why = stalled.length > 0 ? `${stalled.join('、')}的餘額最近沒有在減少` : `${short.map((s) => s.name).join('、')}${moreMonths(needed)}`
  return { headline: NOT_YET, note: latest ? `${why}；其他的大概 ${monthLabel(latest)} 還完` : why, when: NOT_YET }
}

/** Every loan's forecast added up, month by month. */
function addUp(curves: LoanPoint[][]): LoanPoint[] {
  const sums = new Map<string, number>()
  for (const p of curves.flat()) sums.set(p.month, (sums.get(p.month) ?? 0) + p.amount)
  return [...sums].map(([month, amount]) => ({ month, amount })).sort((a, b) => (a.month < b.month ? -1 : 1))
}

/** Null when no closed month ever held a loan. */
export function buildPayoffView({ accounts, closedMonths, recurring }: PayoffInput): PayoffView | null {
  const months = [...closedMonths].sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0))
  const accountsById = new Map(accounts.filter((a) => a.side === 'liability' && a.category === LOAN_CATEGORY).map((a) => [a.id, a]))
  const pointsById = new Map<number, LoanPoint[]>()
  const totals = months.map(({ month, balances }) => {
    const owed = balances.filter((b) => accountsById.has(b.accountId))
    for (const b of owed) pointsById.set(b.accountId, [...(pointsById.get(b.accountId) ?? []), { month, amount: b.amount }])
    return { month, amount: owed.reduce((sum, b) => sum + b.amount, 0) }
  })
  if (pointsById.size === 0) return null
  const now = totals[totals.length - 1]

  if (now.amount === 0) {
    const lastBorrowing = currentBorrowing(totals)
    const paidAt = lastBorrowing.findIndex((p, i) => p.amount === 0 && i > 0)
    const history = lastBorrowing.slice(0, paidAt + 1 || undefined)
    const total = { key: 'total', name: '全部', balance: 0, history, forecast: [], how: null }
    return { total: { ...total, headline: '貸款都還清了', note: `${monthLabel(history[history.length - 1].month)} 還完`, when: '還清了' }, loans: [] }
  }

  // A loan that is no longer in the latest closed month is gone; it still counts in the months that recorded it.
  const loans = [...accountsById.values()]
    .filter((a) => pointsById.get(a.id)?.at(-1)?.month === now.month)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((a) => {
      const history = currentBorrowing(pointsById.get(a.id)!)
      const payment = recurring
        .filter((r) => r.accountId === a.id && r.startMonth <= now.month && (r.endMonth === null || r.endMonth >= now.month))
        .reduce<(typeof recurring)[number] | null>((newest, r) => (newest && newest.startMonth >= r.startMonth ? newest : r), null)
      const estimate = estimatePayoff({ points: history, payment, termMonths: a.termMonths, firstPaymentMonth: a.firstPaymentMonth })
      return { id: a.id, name: a.name, balance: history[history.length - 1].amount, history, estimate }
    })

  const owing = loans.filter((l) => l.balance > 0)
  const start = owing.map((l) => l.history[0].month).sort()[0]
  const curves = owing.flatMap((l) => (l.estimate.status === 'estimated' ? [l.estimate.curve] : []))
  const complete = curves.length === owing.length
  return {
    total: {
      key: 'total',
      name: '全部',
      balance: now.amount,
      history: totals.filter((p) => p.month >= start),
      forecast: complete ? addUp(curves) : [],
      how: complete ? '每筆照自己最近的還款速度估，再加起來' : null,
      ...totalAnswer(owing, now.amount, now.month),
    },
    loans: loans.map(({ id, name, balance, history, estimate }) => ({
      key: String(id),
      name,
      balance,
      history,
      forecast: estimate.status === 'estimated' ? estimate.curve : [],
      how: loanHow(estimate),
      ...loanAnswer(balance, estimate, now.month),
    })),
  }
}
