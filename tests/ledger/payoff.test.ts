import { describe, expect, it } from 'vitest'
import { currentBorrowing, estimatePayoff, type LoanFacts } from '@/lib/ledger/payoff'
import { addMonths } from '@/lib/ledger/trendView'

const from = (month: string, amounts: (number | null)[]) =>
  amounts.flatMap((amount, i) => (amount === null ? [] : [{ month: addMonths(month, i), amount }]))
const loan = (points: LoanFacts['points'], more: Partial<LoanFacts> = {}): LoanFacts => ({ points, payment: null, termMonths: null, firstPaymentMonth: null, ...more })
const estimated = (facts: LoanFacts) => {
  const e = estimatePayoff(facts)
  if (e.status !== 'estimated') throw new Error(`expected an estimate, got ${e.status}`)
  return e
}

/** What the bank would show: `n` payments of `payment` into `amount` at a yearly rate. */
const bank = (amount: number, yearly: number, payment: number, n: number) =>
  Array.from({ length: n }).reduce<number[]>((all) => [...all, Math.round(all[all.length - 1] * (1 + yearly / 12) - payment)], [amount])

describe('estimatePayoff from balances alone', () => {
  it('carries a steady drop on to 0', () => {
    const e = estimated(loan(from('2026-01-01', [100_000, 90_000, 80_000, 70_000])))
    expect(e).toMatchObject({ payoffMonth: '2026-11-01', basis: 'pace', monthly: 10_000 })
    expect(e.curve[0]).toEqual({ month: '2026-05-01', amount: 60_000 })
    expect(e.curve.at(-1)).toEqual({ month: '2026-11-01', amount: 0 })
  })

  it('counts skipped months by the calendar', () => {
    expect(estimated(loan(from('2026-01-01', [100_000, null, 80_000, null, null, 50_000]))).payoffMonth).toBe('2026-11-01')
  })

  it('goes by the last year, not by how slowly the loan started', () => {
    const slowThenFast = [...Array.from({ length: 12 }, () => 240_000), ...Array.from({ length: 13 }, (_, i) => 240_000 - i * 10_000)]
    expect(estimated(loan(from('2024-12-01', slowThenFast)))).toMatchObject({ monthly: 10_000, payoffMonth: '2027-12-01' })
  })

  it('moves the month earlier after extra is paid back', () => {
    const plain = estimated(loan(from('2026-01-01', [100_000, 98_000, 96_000, 94_000])))
    const extra = estimated(loan(from('2026-01-01', [100_000, 98_000, 96_000, 74_000])))
    expect(extra.payoffMonth < plain.payoffMonth).toBe(true)
  })
})

describe('estimatePayoff with the payment from 固定支出', () => {
  // 200,000 over 60 installments at 9% is 4,152 a month. A straight line through the first months would end much later.
  const balances = bank(200_000, 0.09, 4152, 12)

  it('allows for interest, so it lands on the real last installment', () => {
    const e = estimated(loan(from('2025-04-01', balances), { payment: { amount: 4152, startMonth: '2025-04-01' } }))
    expect(e).toMatchObject({ basis: 'payment', monthly: 4152, payoffMonth: addMonths('2025-04-01', 60) })
    expect(estimated(loan(from('2025-04-01', balances))).payoffMonth > addMonths('2025-04-01', 66)).toBe(true)
  })

  it('is not thrown by one wrong balance in the middle', () => {
    const wrong = balances.map((b, i) => (i === 9 ? b - 20_000 : b))
    expect(estimated(loan(from('2025-04-01', wrong), { payment: { amount: 4152, startMonth: '2025-04-01' } })).payoffMonth).toBe(addMonths('2025-04-01', 60))
  })

  it('works without interest, and starts from when payments began', () => {
    const e = estimated(loan(from('2025-10-01', [500_000, 500_000, 500_000, 490_000, 480_000, 470_000]), { payment: { amount: 10_000, startMonth: '2026-01-01' } }))
    expect(e).toMatchObject({ basis: 'payment', payoffMonth: addMonths('2026-03-01', 47) })
  })

  it('moves the month earlier after a lump sum, without taking the lump for the pace', () => {
    const payment = { amount: 10_000, startMonth: '2026-01-01' }
    const e = estimated(loan(from('2026-01-01', [500_000, 490_000, 380_000]), { payment }))
    expect(e).toMatchObject({ basis: 'payment', payoffMonth: addMonths('2026-03-01', 38) })
  })

  it('falls back to the average drop when the payment cannot be what pays this loan', () => {
    const e = estimated(loan(from('2026-01-01', [100_000, 99_000, 98_000, 97_000]), { payment: { amount: 9000, startMonth: '2026-01-01' } }))
    expect(e).toMatchObject({ basis: 'pace', monthly: 1000 })
  })
})

describe('estimatePayoff without an answer', () => {
  it('says how many more months it needs instead of guessing', () => {
    expect(estimatePayoff(loan(from('2026-12-01', [96_000])))).toEqual({ status: 'short', needed: 2 })
    expect(estimatePayoff(loan(from('2026-11-01', [96_000, 90_000])))).toEqual({ status: 'short', needed: 1 })
  })

  it('gives no month while the balance stays the same or goes up', () => {
    expect(estimatePayoff(loan(from('2026-01-01', [50_000, 50_000, 50_000, 50_000])))).toEqual({ status: 'stalled' })
    expect(estimatePayoff(loan(from('2026-01-01', [50_000, 51_000, 52_000])))).toEqual({ status: 'stalled' })
    expect(estimatePayoff(loan(from('2026-01-01', [50_000, 50_000, 50_000]), { payment: { amount: 1000, startMonth: '2026-01-01' } }))).toEqual({ status: 'stalled' })
  })

  it('gives no month when the pace would take longer than any loan', () => {
    expect(estimatePayoff(loan(from('2026-01-01', [1_000_000, 999_999, 999_998])))).toEqual({ status: 'stalled' })
  })

  it('knows a loan that is paid off', () => {
    expect(estimatePayoff(loan(from('2026-01-01', [20_000, 10_000, 0])))).toEqual({ status: 'paid' })
  })
})

describe('estimatePayoff on an account used again', () => {
  const again = from('2026-01-01', [20_000, 0, null, 90_000, 80_000, 70_000])
  it('starts over at the new loan', () => {
    expect(currentBorrowing(again).map((p) => p.amount)).toEqual([90_000, 80_000, 70_000])
    expect(estimated(loan(again)).payoffMonth).toBe('2027-01-01')
    expect(estimatePayoff(loan(from('2026-01-01', [20_000, 10_000, 0, 90_000])))).toEqual({ status: 'short', needed: 2 })
  })
  it('measures the pace after more was borrowed on top', () => {
    expect(estimated(loan(from('2026-01-01', [50_000, 45_000, 90_000, 80_000, 70_000]))).monthly).toBe(10_000)
  })
})

describe('estimatePayoff with a filled-in schedule', () => {
  const schedule = { termMonths: 12, firstPaymentMonth: '2026-02-01' } // last installment 2027-01
  it('uses it while there are too few months', () => {
    const e = estimated(loan(from('2026-02-01', [110_000]), schedule))
    expect(e).toMatchObject({ basis: 'terms', payoffMonth: '2027-01-01', monthly: 10_000 })
    expect(e.curve).toHaveLength(11)
  })
  it('never ends later than the schedule, but may end earlier', () => {
    expect(estimated(loan(from('2026-02-01', [110_000, 105_000, 100_000]), schedule))).toMatchObject({ basis: 'terms', payoffMonth: '2027-01-01' })
    expect(estimated(loan(from('2026-02-01', [110_000, 80_000, 50_000]), schedule))).toMatchObject({ basis: 'pace', payoffMonth: '2026-06-01' })
  })
  it('ignores a schedule that has already run out', () => {
    expect(estimatePayoff(loan(from('2027-03-01', [5000]), schedule))).toEqual({ status: 'short', needed: 2 })
  })
})
