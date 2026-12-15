import { describe, expect, it } from 'vitest'
import { applyRecurringEdit, buildRecurringView, monthBefore, type RecurringRow } from '@/lib/ledger/recurringView'

let n = 0
const row = (over: Partial<RecurringRow>): RecurringRow => ({
  id: ++n,
  name: '影音',
  category: '訂閱',
  amount: 100,
  payFrom: '銀行甲',
  accountId: null,
  accountName: null,
  startMonth: '2026-01-01',
  endMonth: null,
  ...over,
})
const M = '2026-12-01'

describe('buildRecurringView', () => {
  it('is empty with no rows, and still lists every canonical category', () => {
    const v = buildRecurringView([], M)
    expect(v).toMatchObject({ total: 0, ended: [], empty: true })
    expect(v.groups.map((g) => g.category)).toEqual(['訂閱', '公益', '保險', '生產要素', '學習', '貸款還款'])
  })

  it('counts a row on its start month and on its end month, not before or after', () => {
    const rows = [
      row({ name: 'a', amount: 1, startMonth: M }),
      row({ name: 'b', amount: 10, startMonth: '2026-01-01', endMonth: M }),
      row({ name: 'c', amount: 100, startMonth: '2027-01-01' }),
      row({ name: 'd', amount: 1000, startMonth: '2026-01-01', endMonth: '2026-11-01' }),
    ]
    const v = buildRecurringView(rows, M)
    expect(v.total).toBe(11)
    expect(v.groups[0].rows.map((r) => r.name)).toEqual(['b', 'a']) // biggest payment first
    expect(v.ended.map((r) => r.name)).toEqual(['d'])
  })

  it('groups by category with a subtotal, extra categories after the canonical ones', () => {
    const v = buildRecurringView([row({ name: 'x', amount: 5 }), row({ name: 'y', amount: 7 }), row({ name: 'z', category: '雜項', amount: 3 })], M)
    expect(v.groups[0]).toMatchObject({ category: '訂閱', subtotal: 12 })
    expect(v.groups[v.groups.length - 1]).toMatchObject({ category: '雜項', subtotal: 3 })
    expect(v.total).toBe(15)
  })

  it('marks a row that stops this month but still counts it', () => {
    const v = buildRecurringView([row({ amount: 40, endMonth: M })], M)
    expect(v.total).toBe(40)
    expect(v.groups[0].rows[0].endsThisMonth).toBe(true)
    expect(v.ended).toEqual([])
  })

  it('does not mark a row that ends in a later month', () => {
    const v = buildRecurringView([row({ amount: 40, endMonth: '2027-03-01' })], M)
    expect(v.groups[0].rows[0]).toMatchObject({ endsThisMonth: false, endMonth: '2027-03-01' })
  })

  it('keeps the old amount of a changed row as history, not as an ended item', () => {
    const rows = [
      row({ name: '影音', amount: 99, startMonth: '2021-10-01', endMonth: '2025-12-01' }),
      row({ name: '影音', amount: 120, startMonth: '2026-01-01' }),
    ]
    const v = buildRecurringView(rows, M)
    expect(v.ended).toEqual([])
    expect(v.groups[0].rows[0]).toMatchObject({ amount: 120, previousAmount: 99 })
  })

  it('lists a stopped item whose name is gone from the active rows, most recently ended first', () => {
    const rows = [
      row({ name: 'old', startMonth: '2021-01-01', endMonth: '2022-01-01' }),
      row({ name: 'newer', startMonth: '2021-01-01', endMonth: '2026-05-01' }),
    ]
    expect(buildRecurringView(rows, M).ended.map((r) => r.name)).toEqual(['newer', 'old'])
  })

  it('carries a loan link through to the row', () => {
    const v = buildRecurringView([row({ name: '甲信貸', category: '貸款還款', accountId: 9, accountName: '甲信貸' })], M)
    expect(v.groups[5].rows[0]).toMatchObject({ accountId: 9, accountName: '甲信貸' })
  })
})

describe('monthBefore', () => {
  it('steps back one month, across a year end', () => {
    expect(monthBefore('2026-12-01')).toBe('2026-11-01')
    expect(monthBefore('2026-01-01')).toBe('2025-12-01')
  })
})

describe('applyRecurringEdit', () => {
  const a = row({ id: 1001, amount: 50 })
  it('changes an amount in place', () => {
    expect(buildRecurringView(applyRecurringEdit([a], { type: 'amount', id: 1001, amount: 80 }), M).total).toBe(80)
  })
  it('sets and clears an end month', () => {
    const stopped = applyRecurringEdit([a], { type: 'end', id: 1001, endMonth: monthBefore(M) })
    expect(buildRecurringView(stopped, M).ended).toHaveLength(1)
    expect(buildRecurringView(applyRecurringEdit(stopped, { type: 'end', id: 1001, endMonth: null }), M).ended).toHaveLength(0)
  })
  it('changes the pay-from account and adds a row', () => {
    const rows = applyRecurringEdit(applyRecurringEdit([a], { type: 'payFrom', id: 1001, payFrom: '銀行乙' }), { type: 'add', row: row({ id: 2002, name: 'n', amount: 5 }) })
    expect(rows[0].payFrom).toBe('銀行乙')
    expect(buildRecurringView(rows, M).total).toBe(55)
  })
})
