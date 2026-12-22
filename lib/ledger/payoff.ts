import { TERM_MAX } from './loanTerms'
import { addMonths, monthIndex } from './trendView'

// When will a loan be paid off? Worked out from the balances recorded at each month close; nothing has to be filled in.
// Months are 'YYYY-MM-01', amounts are what is still owed.

export type LoanPoint = { month: string; amount: number }

/** The monthly payment recorded under 固定支出 for this loan. */
export type Payment = { amount: number; startMonth: string }

export type LoanFacts = {
  /** Oldest first, one per closed month the loan was recorded in. Never empty. */
  points: LoanPoint[]
  payment: Payment | null
  termMonths: number | null
  firstPaymentMonth: string | null
}

export type Estimate =
  | { status: 'paid' }
  /** Too few closed months; `needed` more and there is an estimate. */
  | { status: 'short'; needed: number }
  /** The balance is not going down, so there is no month to give. */
  | { status: 'stalled' }
  | {
      status: 'estimated'
      payoffMonth: string
      /** What the estimate rests on: the filled-in schedule, the recorded payment, or the average drop alone. */
      basis: 'terms' | 'payment' | 'pace'
      /** The payment, or the average drop per month. */
      monthly: number
      /** One point per month after the last recorded one, down to 0 in `payoffMonth`. */
      curve: LoanPoint[]
    }

/** Fewer closed months than this says nothing about a pace: one or two may just be a balance not updated yet. */
export const MIN_POINTS = 3
const PACE_MONTHS = 12
/** The legal ceiling on interest in Taiwan is 16% a year. A higher fit means the payment is not what is paying this loan down. */
const MAX_MONTHLY_RATE = 0.16 / 12

/** The points since the account last held a new loan: it was at 0 and has a balance again. */
export function currentBorrowing(points: LoanPoint[]): LoanPoint[] {
  let start = 0
  for (let i = 1; i < points.length; i++) if (points[i - 1].amount === 0 && points[i].amount > 0) start = i
  return points.slice(start)
}

/** Drop whatever came before more was borrowed: a balance above the one the stretch started from. */
function sinceLastTopUp(points: LoanPoint[]): LoanPoint[] {
  let start = 0
  for (let i = 1; i < points.length; i++) if (points[i].amount > points[start].amount) start = i
  return points.slice(start)
}

/** Balance after `n` payments at a monthly rate. */
function balanceAfter(balance: number, rate: number, payment: number, n: number): number {
  if (rate === 0) return balance - payment * n
  const growth = (1 + rate) ** n
  return balance * growth - (payment * (growth - 1)) / rate
}

/** The monthly rate at which this payment takes the first balance to the last one. 0 when it was paid down faster than that. */
function fitRate(from: LoanPoint, to: LoanPoint, payment: number): number {
  const n = monthIndex(to.month) - monthIndex(from.month)
  let lo = 0
  let hi = payment / from.amount // here the payment only covers the interest
  if (balanceAfter(from.amount, lo, payment, n) >= to.amount) return 0
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (balanceAfter(from.amount, mid, payment, n) < to.amount) lo = mid
    else hi = mid
  }
  return lo
}

/** Month by month from the last recorded balance down to 0; null when it would take longer than any loan runs. */
function payDown(last: LoanPoint, rate: number, monthly: number): LoanPoint[] | null {
  const curve: LoanPoint[] = []
  let amount = last.amount
  for (let n = 1; n <= TERM_MAX; n++) {
    amount = amount * (1 + rate) - monthly
    // Payments are whole dollars and the rate is fitted, so a small rest can be left over; a bank puts that in the last installment.
    const done = amount <= monthly / 10
    curve.push({ month: addMonths(last.month, n), amount: done ? 0 : Math.round(amount) })
    if (done) return curve
  }
  return null
}

type Pace = { basis: 'payment' | 'pace'; rate: number; monthly: number }

/** How fast the loan is going down now; null when it is not. */
function currentPace(points: LoanPoint[], payment: Payment | null): Pace | null {
  const last = points[points.length - 1]
  if (payment && payment.amount > 0) {
    const paying = points.filter((p) => p.month >= payment.startMonth)
    // A payment that changed a month or two ago is still the one that counts; the balances before it give the rate.
    const from = (paying.length >= MIN_POINTS ? paying : points)[0]
    if (from.amount > last.amount) {
      const rate = fitRate(from, last, payment.amount)
      if (rate <= MAX_MONTHLY_RATE) return { basis: 'payment', rate, monthly: payment.amount }
    }
  }
  const yearAgo = monthIndex(last.month) - PACE_MONTHS
  const from = points.findLast((p) => monthIndex(p.month) <= yearAgo) ?? points[0]
  const drop = (from.amount - last.amount) / (monthIndex(last.month) - monthIndex(from.month))
  return drop > 0 ? { basis: 'pace', rate: 0, monthly: Math.max(1, Math.round(drop)) } : null
}

export function estimatePayoff({ points, payment, termMonths, firstPaymentMonth }: LoanFacts): Estimate {
  const borrowing = currentBorrowing(points)
  const last = borrowing[borrowing.length - 1]
  if (last.amount === 0) return { status: 'paid' }

  const recent = sinceLastTopUp(borrowing)
  const pace = recent.length >= MIN_POINTS ? currentPace(recent, payment) : null
  const curve = pace && payDown(last, pace.rate, pace.monthly)

  // A filled-in schedule is the latest the loan can end. It only tightens the estimate, or stands in while there is none.
  if (termMonths !== null && firstPaymentMonth !== null) {
    const left = monthIndex(firstPaymentMonth) + termMonths - 1 - monthIndex(last.month)
    if (left > 0 && (!curve || left < curve.length)) {
      const rate = pace?.rate ?? 0
      const monthly = rate === 0 ? last.amount / left : (last.amount * rate) / (1 - (1 + rate) ** -left)
      const scheduled = payDown(last, rate, monthly)!
      return { status: 'estimated', payoffMonth: scheduled[scheduled.length - 1].month, basis: 'terms', monthly: Math.round(monthly), curve: scheduled }
    }
  }
  if (pace && curve) return { status: 'estimated', payoffMonth: curve[curve.length - 1].month, basis: pace.basis, monthly: pace.monthly, curve }
  return borrowing.length < MIN_POINTS ? { status: 'short', needed: MIN_POINTS - borrowing.length } : { status: 'stalled' }
}
