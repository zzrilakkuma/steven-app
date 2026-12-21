import { describe, expect, it } from 'vitest'
import { buildMonthView, applyEdit, type ViewAccount, type ViewBalance } from '@/lib/ledger/monthView'
import { STEPS, STEP_INFO, parseStep, sideSummary } from '@/lib/ledger/steps'

const SEEN = new Date('2026-11-05T00:00:00Z')
const acct = (id: number, side: 'asset' | 'liability', category: string): ViewAccount => ({
  id,
  side,
  category,
  name: `帳戶${id}`,
  sortOrder: id,
  archivedAt: null,
  lookupUrl: null,
  originalAmount: null,
  termMonths: null,
  firstPaymentMonth: null,
})
const bal = (accountId: number, amount: number): ViewBalance => ({ accountId, amount, note: null, confirmedAt: SEEN })

const view = buildMonthView({
  month: '2026-12-01',
  accounts: [acct(1, 'asset', '現金'), acct(2, 'asset', '投資'), acct(3, 'liability', '貸款')],
  snapshot: null,
  balances: [],
  previous: { month: '2026-11-01', balances: [bal(1, 100), bal(2, 1000), bal(3, 400)] },
})

describe('parseStep', () => {
  it('accepts the three steps', () => {
    for (const s of STEPS) expect(parseStep(s)).toBe(s)
  })
  it('falls back to assets for anything else', () => {
    for (const raw of [null, undefined, '', 'Assets', 'close', '2']) expect(parseStep(raw)).toBe('assets')
  })
})

describe('STEP_INFO', () => {
  it('chains every step to the next and back', () => {
    for (const s of STEPS) {
      const { prev, next } = STEP_INFO[s]
      if (next) expect(STEP_INFO[next].prev).toBe(s)
      if (prev) expect(STEP_INFO[prev].next).toBe(s)
    }
    expect(STEP_INFO.assets.prev).toBeNull()
    expect(STEP_INFO.review.next).toBeNull()
  })
})

describe('sideSummary', () => {
  it('counts rows and carried rows per side, with total and delta', () => {
    expect(sideSummary(view, 'asset')).toEqual({ side: 'asset', total: 1100, delta: 0, count: 2, carried: 2 })
    expect(sideSummary(view, 'liability')).toEqual({ side: 'liability', total: 400, delta: 0, count: 1, carried: 1 })
  })
  it('drops the carried count as rows are confirmed', () => {
    const edited = applyEdit(view, { type: 'amount', accountId: 1, amount: 150, note: null })
    expect(sideSummary(edited, 'asset')).toEqual({ side: 'asset', total: 1150, delta: 50, count: 2, carried: 1 })
  })
  it('has no delta without a previous month', () => {
    const first = buildMonthView({ ...{ month: '2026-12-01', accounts: [acct(1, 'asset', '現金')], snapshot: null, balances: [] }, previous: null })
    expect(sideSummary(first, 'asset').delta).toBeNull()
  })
})
