import { describe, expect, it } from 'vitest'
import { isFirstMonth, isTerm, loanCells, loanProgress, parseFirstMonth, parseTerm, showsProgress } from '@/lib/ledger/loanProgress'

const loan = { amount: 380000, originalAmount: 600000, termMonths: 84, firstPaymentMonth: '2024-03-01' }

describe('loanProgress', () => {
  it('works out the paid share, the installments left from this month on, and the last month', () => {
    // 2024-03 is installment 1, so 2026-12 is installment 34 and 84 − 33 = 51 are still due, this one included.
    expect(loanProgress(loan, '2026-12-01')).toEqual({ paidPercent: 36, remaining: 51, payoffMonth: '2031-02-01', paidOff: false })
  })

  it('counts the whole term before the first installment and none after the last', () => {
    expect(loanProgress(loan, '2024-01-01').remaining).toBe(84)
    expect(loanProgress(loan, '2024-03-01').remaining).toBe(84)
    expect(loanProgress(loan, '2031-02-01').remaining).toBe(1)
    expect(loanProgress(loan, '2031-03-01').remaining).toBe(0)
  })

  it('rounds the share down and keeps it between 0 and 100', () => {
    expect(loanProgress({ ...loan, amount: 1 }, '2026-12-01').paidPercent).toBe(99)
    expect(loanProgress({ ...loan, amount: 0 }, '2026-12-01')).toMatchObject({ paidPercent: 100, paidOff: true })
    expect(loanProgress({ ...loan, amount: 700000 }, '2026-12-01').paidPercent).toBe(0)
  })

  it('leaves out what was not filled in instead of guessing', () => {
    expect(loanProgress({ ...loan, termMonths: null }, '2026-12-01')).toEqual({ paidPercent: 36, remaining: null, payoffMonth: null, paidOff: false })
    expect(loanProgress({ ...loan, firstPaymentMonth: null }, '2026-12-01')).toMatchObject({ remaining: null, payoffMonth: null })
    expect(loanProgress({ ...loan, originalAmount: null }, '2026-12-01')).toMatchObject({ paidPercent: null, remaining: 51 })
    expect(loanProgress({ ...loan, originalAmount: 0 }, '2026-12-01').paidPercent).toBeNull()
  })

  it('crosses year ends', () => {
    expect(loanProgress({ ...loan, termMonths: 12, firstPaymentMonth: '2026-02-01' }, '2026-12-01')).toMatchObject({ remaining: 2, payoffMonth: '2027-01-01' })
  })
})

describe('loanCells', () => {
  const read = (l: Parameters<typeof loanCells>[0]) => loanCells(l, '2026-12-01').map((c) => `${c.label} ${c.value ?? '待填'}`)
  it('gives the three answers once everything is filled in', () => {
    expect(read(loan)).toEqual(['已還 36%', '剩下 51 期', '還清 2031/02'])
  })
  it('asks for each missing field by name, and keeps what is already filled in', () => {
    expect(read({ ...loan, originalAmount: null, termMonths: null, firstPaymentMonth: null })).toEqual(['原貸金額 待填', '總共幾期 待填', '第一期 待填'])
    expect(read({ ...loan, termMonths: null })).toEqual(['已還 36%', '總共幾期 待填', '第一期 2024/03'])
    expect(read({ ...loan, firstPaymentMonth: null })).toEqual(['已還 36%', '總共幾期 84 期', '第一期 待填'])
  })
  it('leads each cell to the same field whether it asks or answers', () => {
    const fields = ['originalAmount', 'termMonths', 'firstPaymentMonth']
    expect(loanCells(loan, '2026-12-01').map((c) => c.field)).toEqual(fields)
    expect(loanCells({ ...loan, originalAmount: null, termMonths: null }, '2026-12-01').map((c) => c.field)).toEqual(fields)
  })
  it('has none once the balance is 0', () => {
    expect(read({ ...loan, amount: 0, termMonths: null })).toEqual([])
  })
})

describe('parseTerm and parseFirstMonth', () => {
  it('takes 1–600 installments, blank as null, anything else as wrong', () => {
    expect(parseTerm(' 84 ')).toBe(84)
    expect(parseTerm('')).toBeNull()
    for (const bad of ['0', '601', '8.5', '-3', 'abc', '1000']) expect(parseTerm(bad)).toBeUndefined()
  })
  it('turns a month input value into the first of that month', () => {
    expect(parseFirstMonth('2024-03')).toBe('2024-03-01')
    expect(parseFirstMonth('')).toBeNull()
    for (const bad of ['2024-13', '2024-3', '2024-03-15', 'march']) expect(parseFirstMonth(bad)).toBeUndefined()
  })
  it('guards the server side the same way', () => {
    expect([isTerm(null), isTerm(84), isTerm(0), isTerm(601), isTerm(1.5), isTerm('84')]).toEqual([true, true, false, false, false, false])
    expect([isFirstMonth(null), isFirstMonth('2024-03-01'), isFirstMonth('2024-03-02'), isFirstMonth('2024-03'), isFirstMonth(3)]).toEqual([true, true, false, false, false])
  })
})

describe('showsProgress', () => {
  const none = { originalAmount: null, termMonths: null }
  it('shows on every loan and installment row, filled in or not', () => {
    expect(showsProgress({ side: 'liability', category: '貸款' }, none)).toBe(true)
    expect(showsProgress({ side: 'liability', category: '分期' }, none)).toBe(true)
  })
  it('stays off other liabilities until something is filled in, and off assets always', () => {
    expect(showsProgress({ side: 'liability', category: '借款' }, none)).toBe(false)
    expect(showsProgress({ side: 'liability', category: '借款' }, { ...none, termMonths: 12 })).toBe(true)
    expect(showsProgress({ side: 'liability', category: '其他' }, { ...none, originalAmount: 5000 })).toBe(true)
    expect(showsProgress({ side: 'asset', category: '貸款' }, { originalAmount: 1, termMonths: 1 })).toBe(false)
  })
})
