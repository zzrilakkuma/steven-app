import { describe, expect, it } from 'vitest'
import { formatAmount, formatDelta, isWritableMonth, monthLabel, parseMonthParam } from '@/lib/ledger/format'
import { taipeiMonth } from '@/lib/time'

describe('formatAmount', () => {
  it('uses thousands separators, no currency sign', () => {
    expect(formatAmount(0)).toBe('0')
    expect(formatAmount(940660)).toBe('940,660')
    expect(formatAmount(1529668)).toBe('1,529,668')
  })
  it('writes a negative with a real minus sign', () => {
    expect(formatAmount(-589008)).toBe('−589,008')
  })
})

describe('formatDelta', () => {
  it('signs it, and writes 0 for no change', () => {
    expect(formatDelta(12340)).toBe('+12,340')
    expect(formatDelta(-8000)).toBe('−8,000')
    expect(formatDelta(0)).toBe('0')
  })
})

describe('months', () => {
  it('labels 2026-12-01 as 2026/12', () => {
    expect(monthLabel('2026-12-01')).toBe('2026/12')
  })

  it('takes the month in Taipei, not UTC', () => {
    expect(taipeiMonth(new Date('2026-11-30T16:00:00Z'))).toBe('2026-12-01') // 12/1 00:00 in Taipei
    expect(taipeiMonth(new Date('2026-11-30T15:59:59Z'))).toBe('2026-11-01')
    expect(taipeiMonth(new Date('2026-12-15T02:00:00Z'))).toBe('2026-12-01')
  })

  const now = new Date('2026-12-15T02:00:00Z')
  it('parses ?month=YYYY-MM and falls back to the current month for anything else', () => {
    expect(parseMonthParam('2026-10', now)).toBe('2026-10-01')
    expect(parseMonthParam(undefined, now)).toBe('2026-12-01')
    for (const bad of ['', '2026-13', '2026-00', '2026-1', '2026-10-01', 'abc', '2027-01']) {
      expect(parseMonthParam(bad, now)).toBe('2026-12-01')
    }
  })

  it('accepts only first-of-month keys up to the current month for writes', () => {
    expect(isWritableMonth('2026-12-01', now)).toBe(true)
    expect(isWritableMonth('2021-10-01', now)).toBe(true)
    expect(isWritableMonth('2027-01-01', now)).toBe(false)
    expect(isWritableMonth('2026-12-02', now)).toBe(false)
    expect(isWritableMonth('2026-12', now)).toBe(false)
    expect(isWritableMonth(null, now)).toBe(false)
  })
})
