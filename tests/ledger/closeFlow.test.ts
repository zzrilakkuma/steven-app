import { describe, expect, it } from 'vitest'
import { carriedRows, neighbours, parseStep, stepHref } from '@/lib/ledger/closeFlow'
import { buildMonthView } from '@/lib/ledger/monthView'

describe('parseStep', () => {
  it('reads a known step', () => {
    expect(parseStep('liabilities')).toBe('liabilities')
    expect(parseStep('summary')).toBe('summary')
  })

  it('starts at the first step when the value is missing or unknown', () => {
    expect(parseStep(undefined)).toBe('assets')
    expect(parseStep('')).toBe('assets')
    expect(parseStep('5')).toBe('assets')
  })
})

describe('step links', () => {
  it('the first step is the bare entry url', () => {
    expect(stepHref('assets')).toBe('/ledger/close')
    expect(stepHref('monthly')).toBe('/ledger/close?step=monthly')
  })

  it('has no previous step at the start and no next step at the end', () => {
    expect(neighbours('assets')).toEqual({ prev: null, next: { key: 'liabilities', label: '負債' } })
    expect(neighbours('monthly').prev?.key).toBe('liabilities')
    expect(neighbours('summary')).toEqual({ prev: { key: 'monthly', label: '固定支出' }, next: null })
  })
})

describe('carriedRows', () => {
  const accounts = [
    { id: 1, side: 'asset' as const, category: '現金', name: '活存', sortOrder: 0, archivedAt: null },
    { id: 2, side: 'asset' as const, category: '投資', name: '基金', sortOrder: 1, archivedAt: null },
    { id: 3, side: 'liability' as const, category: '貸款', name: '信貸', sortOrder: 0, archivedAt: null },
  ]
  const seen = new Date('2026-12-02T03:00:00Z')

  it('lists every row when nothing is stored for the month yet', () => {
    const view = buildMonthView({
      month: '2026-12-01',
      accounts,
      snapshot: null,
      balances: [],
      previous: { month: '2026-11-01', balances: [1, 2, 3].map((accountId) => ({ accountId, amount: 100, note: null, confirmedAt: seen })) },
    })
    expect(carriedRows(view).map((r) => r.name)).toEqual(['活存', '基金', '信貸'])
  })

  it('leaves out rows that were confirmed, in screen order', () => {
    const view = buildMonthView({
      month: '2026-12-01',
      accounts,
      snapshot: { closedAt: null },
      balances: [
        { accountId: 3, amount: 500, note: null, confirmedAt: null },
        { accountId: 1, amount: 100, note: null, confirmedAt: seen },
        { accountId: 2, amount: 200, note: null, confirmedAt: null },
      ],
      previous: null,
    })
    expect(carriedRows(view)).toEqual([
      { accountId: 2, name: '基金', amount: 200, side: 'asset', category: '投資' },
      { accountId: 3, name: '信貸', amount: 500, side: 'liability', category: '貸款' },
    ])
  })
})
