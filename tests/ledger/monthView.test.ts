import { describe, expect, it } from 'vitest'
import { applyEdit, buildMonthView, loanRise, type MonthInput, type ViewAccount, type ViewBalance } from '@/lib/ledger/monthView'

const SEEN = new Date('2026-11-05T00:00:00Z')

const acct = (id: number, side: 'asset' | 'liability', category: string, name: string, extra: Partial<ViewAccount> = {}): ViewAccount => ({
  id,
  side,
  category,
  name,
  sortOrder: id,
  archivedAt: null,
  lookupUrl: null,
  originalAmount: null,
  termMonths: null,
  firstPaymentMonth: null,
  ...extra,
})
const bal = (accountId: number, amount: number, extra: Partial<ViewBalance> = {}): ViewBalance => ({
  accountId,
  amount,
  note: null,
  confirmedAt: SEEN,
  ...extra,
})

const accounts = [
  acct(1, 'asset', '現金', '錢包'),
  acct(2, 'asset', '現金', '活存'),
  acct(3, 'asset', '投資', '基金'),
  acct(4, 'liability', '貸款', '甲信貸'),
  acct(5, 'asset', '現金', '舊帳戶', { archivedAt: SEEN }),
]

const previous = {
  month: '2026-10-01',
  balances: [bal(1, 100), bal(2, 200), bal(3, 1000), bal(4, 500), bal(5, 50, { note: '舊' })],
}

const base: MonthInput = { month: '2026-12-01', accounts, snapshot: null, balances: [], previous }

const group = (v: ReturnType<typeof buildMonthView>, side: string, category: string) =>
  v.groups.find((g) => g.side === side && g.category === category)!

describe('buildMonthView: nothing stored yet', () => {
  it('prefills from the previous snapshot, all carried, skipping archived accounts', () => {
    const v = buildMonthView(base)
    expect(group(v, 'asset', '現金').rows).toEqual([
      { accountId: 1, name: '錢包', amount: 100, note: null, state: 'carried', previousAmount: 100, lookupUrl: null, originalAmount: null, termMonths: null, firstPaymentMonth: null },
      { accountId: 2, name: '活存', amount: 200, note: null, state: 'carried', previousAmount: 200, lookupUrl: null, originalAmount: null, termMonths: null, firstPaymentMonth: null },
    ])
    expect(v.closed).toBe(false)
    expect(v.empty).toBe(false)
    expect(v.totals).toEqual({ assets: 1300, liabilities: 500, net: 800 })
  })

  it('compares with the previous snapshot, which may be older than last month', () => {
    const v = buildMonthView(base)
    expect(v.previous).toEqual({ month: '2026-10-01', totals: { assets: 1350, liabilities: 500, net: 850 } })
    // the archived account's 50 left with it
    expect(v.delta).toEqual({ assets: -50, liabilities: 0, net: -50 })
  })

  it('is empty with no previous snapshot and no delta', () => {
    const v = buildMonthView({ ...base, previous: null })
    expect(v.empty).toBe(true)
    expect(v.delta).toBeNull()
    expect(v.totals).toEqual({ assets: 0, liabilities: 0, net: 0 })
  })
})

describe('buildMonthView: stored month', () => {
  it('marks rows by confirmedAt and shows only accounts that have a balance row', () => {
    const v = buildMonthView({
      ...base,
      snapshot: { closedAt: null },
      balances: [bal(1, 120, { note: '多了零用錢' }), bal(2, 200, { confirmedAt: null }), bal(4, 400)],
    })
    expect(group(v, 'asset', '現金').rows).toEqual([
      { accountId: 1, name: '錢包', amount: 120, note: '多了零用錢', state: 'confirmed', previousAmount: 100, lookupUrl: null, originalAmount: null, termMonths: null, firstPaymentMonth: null },
      { accountId: 2, name: '活存', amount: 200, note: null, state: 'carried', previousAmount: 200, lookupUrl: null, originalAmount: null, termMonths: null, firstPaymentMonth: null },
    ])
    expect(group(v, 'asset', '投資').rows).toEqual([]) // removed this month
    expect(v.totals).toEqual({ assets: 320, liabilities: 400, net: -80 })
    expect(v.closed).toBe(false)
    expect(v.closedOn).toBeNull()
  })

  it('reports closed, and still lists an archived account that has a row (a past month)', () => {
    const v = buildMonthView({
      ...base,
      month: '2026-10-01',
      snapshot: { closedAt: SEEN },
      balances: previous.balances,
      previous: null,
    })
    expect(v.closed).toBe(true)
    expect(v.closedOn).toBe('2026-11-05')
    expect(buildMonthView({ ...base, snapshot: { closedAt: new Date('2026-11-04T17:00:00Z') }, balances: [] }).closedOn).toBe('2026-11-05') // UTC 4th, Taipei 5th
    expect(group(v, 'asset', '現金').rows.map((r) => r.name)).toEqual(['錢包', '活存', '舊帳戶'])
  })

  it('keeps a zero balance as a row and a negative net as a negative number', () => {
    const v = buildMonthView({ ...base, snapshot: { closedAt: null }, balances: [bal(1, 0), bal(4, 900)] })
    expect(group(v, 'asset', '現金').rows[0]).toMatchObject({ amount: 0 })
    expect(v.totals.net).toBe(-900)
    expect(v.empty).toBe(false)
  })
})

describe('buildMonthView: groups', () => {
  it('lists every canonical category, assets before liabilities, even when empty', () => {
    const v = buildMonthView({ ...base, previous: null })
    expect(v.groups.map((g) => `${g.side}:${g.category}`)).toEqual([
      'asset:現金',
      'asset:投資',
      'asset:應收帳款',
      'asset:加密貨幣',
      'asset:其他',
      'liability:貸款',
      'liability:分期',
      'liability:借款',
      'liability:其他',
    ])
  })

  it('appends a category that is not canonical after the canonical ones of its side', () => {
    const odd = acct(9, 'liability', '生產要素', '筆電')
    const v = buildMonthView({
      ...base,
      accounts: [...accounts, odd],
      snapshot: { closedAt: null },
      balances: [bal(9, 300)],
    })
    expect(v.groups.at(-1)).toMatchObject({ side: 'liability', category: '生產要素', subtotal: 300 })
  })

  it('orders rows by sortOrder, then id, and sums subtotals', () => {
    const a = [acct(1, 'asset', '現金', 'B', { sortOrder: 2 }), acct(2, 'asset', '現金', 'A', { sortOrder: 1 }), acct(3, 'asset', '現金', 'C', { sortOrder: 2 })]
    const v = buildMonthView({ ...base, accounts: a, previous: null, snapshot: { closedAt: null }, balances: [bal(1, 1), bal(2, 2), bal(3, 3)] })
    expect(group(v, 'asset', '現金').rows.map((r) => r.name)).toEqual(['A', 'B', 'C'])
    expect(group(v, 'asset', '現金').subtotal).toBe(6)
  })

  it('throws on a balance for an unknown account', () => {
    expect(() => buildMonthView({ ...base, snapshot: { closedAt: null }, balances: [bal(99, 1)] })).toThrow()
  })
})

describe('applyEdit', () => {
  const v = buildMonthView(base)

  it('an amount edit confirms the row, keeps the note, and moves the totals and delta', () => {
    const next = applyEdit(v, { type: 'amount', accountId: 1, amount: 150, note: '改了' })
    expect(group(next, 'asset', '現金').rows[0]).toEqual({ accountId: 1, name: '錢包', amount: 150, note: '改了', state: 'confirmed', previousAmount: 100, lookupUrl: null, originalAmount: null, termMonths: null, firstPaymentMonth: null })
    expect(group(next, 'asset', '現金').subtotal).toBe(350)
    expect(next.totals.assets).toBe(1350)
    expect(next.delta).toEqual({ assets: 0, liabilities: 0, net: 0 })
  })

  it('"unchanged" only confirms', () => {
    const next = applyEdit(v, { type: 'unchanged', accountId: 2 })
    expect(group(next, 'asset', '現金').rows[1]).toMatchObject({ amount: 200, state: 'confirmed' })
    expect(next.totals).toEqual(v.totals)
  })

  it('remove drops the row and its amount', () => {
    const next = applyEdit(v, { type: 'remove', accountId: 3 })
    expect(group(next, 'asset', '投資').rows).toEqual([])
    expect(next.totals.assets).toBe(300)
  })

  it('close flips closed and nothing else; the input is not mutated', () => {
    const next = applyEdit(v, { type: 'close', on: '2026-12-18' })
    expect(next.closed).toBe(true)
    expect(next.closedOn).toBe('2026-12-18')
    expect({ ...next, closed: false, closedOn: null }).toEqual(v)
    expect(v.closed).toBe(false)
    expect(v.closedOn).toBeNull()
  })

  it('an edit for an account not on screen changes nothing', () => {
    expect(applyEdit(v, { type: 'remove', accountId: 99 })).toEqual(v)
  })

  it('details change the account fields without marking the row seen', () => {
    const view = buildMonthView({
      month: '2026-12-01',
      accounts: [acct(1, 'liability', '貸款', '甲信貸')],
      snapshot: { closedAt: null },
      balances: [bal(1, 100, { confirmedAt: null })],
      previous: null,
    })
    const details = { lookupUrl: 'https://a.example', originalAmount: 500, termMonths: 84, firstPaymentMonth: '2024-03-01' }
    const row = applyEdit(view, { type: 'details', accountId: 1, ...details }).groups.flatMap((g) => g.rows)[0]
    expect(row).toMatchObject({ ...details, state: 'carried', amount: 100 })
  })
})

describe('loanRise: a loan that is higher than the month before', () => {
  const stored = (amount: number, more: Partial<MonthInput> = {}) =>
    buildMonthView({ ...base, snapshot: { closedAt: null }, balances: [bal(1, 100), bal(4, amount)], ...more })
  const rise = (v: ReturnType<typeof buildMonthView>, side = 'liability', category = '貸款') => {
    const g = group(v, side, category)
    return loanRise(v, g, g.rows[0])
  }

  it('is how much more is owed than last month', () => {
    expect(rise(stored(537))).toBe(37)
  })

  it('is nothing when the loan went down or stayed', () => {
    expect(rise(stored(480))).toBeNull()
    expect(rise(stored(500))).toBeNull()
    expect(rise(buildMonthView(base))).toBeNull()
  })

  it('shows up as soon as a higher amount is typed, and goes when it is corrected', () => {
    const typed = applyEdit(stored(480), { type: 'amount', accountId: 4, amount: 840, note: null })
    expect(rise(typed)).toBe(340)
    expect(rise(applyEdit(typed, { type: 'amount', accountId: 4, amount: 480, note: null }))).toBeNull()
  })

  it('does not ask about a new loan: one that was not there, or was at 0, last month', () => {
    expect(rise(stored(537, { previous: { month: '2026-10-01', balances: [bal(1, 100)] } }))).toBeNull()
    expect(rise(stored(537, { previous: { month: '2026-10-01', balances: [bal(1, 100), bal(4, 0)] } }))).toBeNull()
    expect(rise(stored(537, { previous: null }))).toBeNull()
  })

  it('only asks about loans, and not once the month is closed', () => {
    const v = buildMonthView({ ...base, snapshot: { closedAt: null }, balances: [bal(1, 150), bal(4, 537)] })
    expect(rise(v, 'asset', '現金')).toBeNull()
    expect(rise(stored(537, { snapshot: { closedAt: SEEN } }))).toBeNull()
  })
})
