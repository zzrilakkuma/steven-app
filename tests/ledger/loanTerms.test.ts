import { describe, expect, it } from 'vitest'
import { isFirstMonth, isTerm, parseFirstMonth, parseTerm } from '@/lib/ledger/loanTerms'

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
