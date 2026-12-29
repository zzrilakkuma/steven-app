import { describe, expect, it } from 'vitest'
import { buildChargesView, dayLabel, shiftMonth, type ChargeRow, type MailState } from '@/lib/ledger/chargesView'

const OK: MailState = { connected: true, lastStatus: 'ok', unreadable: 0 }
let nextId = 1
const charge = (authorizedOn: string, authorizedTime: string, amount: number, over: Partial<ChargeRow> = {}): ChargeRow => ({
  id: nextId++,
  authorizedOn,
  authorizedTime,
  amount,
  currency: 'TWD',
  merchant: null,
  category: '餐飲',
  region: 'TW',
  cardLast4: '4321',
  ...over,
})

describe('buildChargesView', () => {
  const rows = [
    charge('2026-12-24', '18:05', 449, { merchant: '假想購物', category: '家具家飾裝潢' }),
    charge('2026-12-24', '20:37', 1300, { merchant: '虛構交通', category: '交通∕運輸' }),
    charge('2026-12-27', '17:28', 190),
    charge('2026-12-27', '08:10', 60),
    charge('2026-12-22', '20:32', 140, { category: '交通∕運輸' }),
  ]
  const view = buildChargesView(rows, '2026-12-01', '2026-12-01', OK)

  it('合計、筆數、刷到哪一天', () => {
    expect(view.total).toBe(2139)
    expect(view.count).toBe(5)
    expect(view.through).toBe('12/27')
    expect(view.empty).toBeNull()
    expect(view.notices).toEqual([])
  })

  it('一天一組，新的在前，組內晚的在前，各有小計', () => {
    expect(view.days.map((d) => [d.label, d.subtotal, d.lines.map((l) => l.amount)])).toEqual([
      ['12/27（日）', 250, ['190', '60']],
      ['12/24（四）', 1749, ['1,300', '449']],
      ['12/22（二）', 140, ['140']],
    ])
  })

  it('有店名寫店名、類別放小字；沒有店名就用類別當名稱', () => {
    expect(view.days[1].lines[0]).toMatchObject({ title: '虛構交通', sub: '20:37・交通∕運輸' })
    expect(view.days[0].lines[0]).toMatchObject({ title: '餐飲', sub: '17:28' })
  })

  it('類別由大到小，占比加起來是全部', () => {
    expect(view.categories.map((c) => [c.category, c.amount, c.count])).toEqual([
      ['交通∕運輸', 1440, 2],
      ['家具家飾裝潢', 449, 1],
      ['餐飲', 250, 2],
    ])
    expect(view.categories.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1)
  })

  it('外幣不算進合計，列上寫幣別；海外和第二張卡寫在小字', () => {
    const v = buildChargesView(
      [charge('2026-12-25', '09:00', 13, { currency: 'US$', merchant: 'EXAMPLE SHOP', category: null, region: 'US' }), charge('2026-12-25', '10:00', 100, { cardLast4: '8765' })],
      '2026-12-01',
      '2026-12-01',
      OK,
    )
    expect(v.total).toBe(100)
    expect(v.foreign).toBe(1)
    expect(v.days[0].subtotal).toBe(100)
    expect(v.days[0].lines.map((l) => [l.title, l.sub, l.amount])).toEqual([
      ['餐飲', '10:00・卡 8765', '100'],
      ['EXAMPLE SHOP', '09:00・其他・在 US・卡 4321', 'US$ 13'],
    ])
    expect(v.categories.map((c) => c.category)).toEqual(['餐飲'])
  })

  it('沒有刷卡時說為什麼', () => {
    const none = (month: string, mail: MailState) => buildChargesView([], month, '2026-12-01', mail).empty
    expect(none('2026-12-01', { connected: false, lastStatus: null, unreadable: 0 })).toBe('還沒連上信箱，連上之後刷卡會自己出現在這裡')
    expect(none('2026-12-01', OK)).toBe('這個月還沒有刷卡通知')
    expect(none('2026-11-01', OK)).toBe('這個月沒有刷卡紀錄')
  })

  it('讀信出狀況時安靜地說一句', () => {
    const notices = (mail: MailState) => buildChargesView(rows, '2026-12-01', '2026-12-01', mail).notices
    expect(notices({ connected: true, lastStatus: 'auth', unreadable: 0 })).toEqual(['信箱的授權過期了，重新連一次之後才會有新的'])
    expect(notices({ connected: true, lastStatus: 'error', unreadable: 2 })).toEqual(['上次讀信箱失敗，下個整點會再試', '有 2 封通知信裡有讀不懂的消費，沒算進來'])
  })
})

describe('日期', () => {
  it('dayLabel 不補零，帶星期', () => {
    expect(dayLabel('2026-12-07')).toBe('12/7（一）')
    expect(dayLabel('2027-01-01')).toBe('1/1（五）')
  })
  it('shiftMonth 跨年', () => {
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01')
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01')
  })
})
