import { describe, expect, it } from 'vitest'
import { buildChargesView, dayLabel, keepOrder, shiftMonth, type CategoryRules, type ChargeRow, type MailState } from '@/lib/ledger/chargesView'

const OK: MailState = { connected: true, lastStatus: 'ok', unreadable: 0 }
const rulesOf = (byMerchant: Record<string, string> = {}, bankCategories: string[] = []): CategoryRules => ({
  byMerchant: new Map(Object.entries(byMerchant)),
  bankCategories,
})
const NO_RULES = rulesOf()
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
  const view = buildChargesView(rows, '2026-12-01', '2026-12-01', OK, NO_RULES)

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
      NO_RULES,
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
    const none = (month: string, mail: MailState) => buildChargesView([], month, '2026-12-01', mail, NO_RULES).empty
    expect(none('2026-12-01', { connected: false, lastStatus: null, unreadable: 0 })).toBe('還沒連上信箱，連上之後刷卡會自己出現在這裡')
    expect(none('2026-12-01', OK)).toBe('這個月還沒有刷卡通知')
    expect(none('2026-11-01', OK)).toBe('這個月沒有刷卡紀錄')
  })

  it('讀信出狀況時安靜地說一句', () => {
    const notices = (mail: MailState) => buildChargesView(rows, '2026-12-01', '2026-12-01', mail, NO_RULES).notices
    expect(notices({ connected: true, lastStatus: 'auth', unreadable: 0 })).toEqual(['信箱的授權過期了，重新連一次之後才會有新的'])
    expect(notices({ connected: true, lastStatus: 'error', unreadable: 2 })).toEqual(['上次讀信箱失敗，下個整點會再試', '有 2 封通知信裡有讀不懂的消費，沒算進來'])
  })
})

describe('花在哪裡的店家', () => {
  const view = (rows: ChargeRow[], rules: CategoryRules = NO_RULES) => buildChargesView(rows, '2026-12-01', '2026-12-01', OK, rules)
  const category = (v: ReturnType<typeof view>, name: string) => v.categories.find((c) => c.category === name)!
  const shop = (v: ReturnType<typeof view>, name: string, at: string) => category(v, at).shops.find((s) => s.name === name)!
  const at = (day: string, amount: number, merchant: string | null, cat: string | null, over: Partial<ChargeRow> = {}) =>
    charge(day, '12:00', amount, { merchant, category: cat, ...over })

  it('同一家店的不同寫法併成一行，金額和筆數加起來', () => {
    const v = view([at('2026-12-02', 149, 'Spotify P1A2B3C4D5', '娛樂'), at('2026-12-20', 1000, 'Spotify P9F8E7D6C5', '娛樂')])
    expect(category(v, '娛樂').shops).toEqual([
      { key: 'spotify', name: 'Spotify', amount: 1149, count: 2, sub: '2 筆', changed: false, bankLabel: '照銀行分的（娛樂）', bankCategory: '娛樂', moves: 2, spread: null },
    ])
    expect(category(v, '娛樂').unnamed).toBeNull()
  })

  it('店名用最近那一筆的寫法', () => {
    const v = view([at('2026-12-20', 1, 'Example Shop', '餐飲'), at('2026-12-02', 1, 'EXAMPLE SHOP', '餐飲')])
    expect(category(v, '餐飲').shops.map((s) => s.name)).toEqual(['Example Shop'])
  })

  it('花得多的在前，一樣多照店名', () => {
    const v = view([at('2026-12-02', 50, '乙店', '餐飲'), at('2026-12-02', 300, '丙店', '餐飲'), at('2026-12-02', 50, '甲店', '餐飲')])
    const expected = ['乙店', '甲店'].sort((a, b) => a.localeCompare(b, 'zh-Hant'))
    expect(category(v, '餐飲').shops.map((s) => s.name)).toEqual(['丙店', ...expected])
  })

  it('整行都在同一個國外地區才寫在哪裡', () => {
    const v = view([
      at('2026-12-02', 30, '甲店', '餐飲', { region: 'US' }),
      at('2026-12-03', 30, '甲店', '餐飲', { region: 'US' }),
      at('2026-12-02', 20, '乙店', '餐飲', { region: 'US' }),
      at('2026-12-03', 20, '乙店', '餐飲'),
      at('2026-12-02', 10, '丙店', '餐飲', { region: 'US' }),
      at('2026-12-03', 10, '丙店', '餐飲', { region: 'JP' }),
    ])
    expect(category(v, '餐飲').shops.map((s) => [s.name, s.sub])).toEqual([
      ['甲店', '2 筆・在 US'],
      ['乙店', '2 筆'],
      ['丙店', '2 筆'],
    ])
  })

  it('沒有店名的另外放一行，新的在前；外幣不算', () => {
    const older = at('2026-12-02', 1200, null, '餐飲')
    const newer = at('2026-12-27', 60, null, '餐飲')
    const v = view([older, newer, at('2026-12-28', 5, null, '餐飲', { currency: 'US$' }), at('2026-12-28', 5, '甲店', '餐飲', { currency: 'US$' })])
    expect(category(v, '餐飲').shops).toEqual([])
    expect(category(v, '餐飲').unnamed).toEqual({
      amount: 1260,
      count: 2,
      lines: [
        { id: newer.id, label: '12/27（日）', amount: '60' },
        { id: older.id, label: '12/2（三）', amount: '1,200' },
      ],
    })
  })

  it('改過類別的店：合計、那一天的小字、店那一行都跟著換，標題照銀行寫的', () => {
    const rows = [at('2026-12-02', 500, '富邦ｍｏｍｏ－ＥＣ', '家電∕３Ｃ通訊'), at('2026-12-03', 100, '甲店', '餐飲')]
    const v = view(rows, rulesOf({ momo: '日用品' }))
    expect(v.categories.map((c) => [c.category, c.amount, c.count])).toEqual([
      ['日用品', 500, 1],
      ['餐飲', 100, 1],
    ])
    expect(v.days[1].lines[0]).toMatchObject({ title: '富邦ｍｏｍｏ－ＥＣ', sub: '12:00・日用品' })
    expect(shop(v, 'momo', '日用品')).toMatchObject({ changed: true, sub: '1 筆・你改過', bankLabel: '照銀行分的（家電∕３Ｃ通訊）', bankCategory: '家電∕３Ｃ通訊' })
    expect(shop(v, '甲店', '餐飲')).toMatchObject({ changed: false, sub: '1 筆' })
  })

  const spreadRows = [
    at('2026-12-02', 10, '樂購蝦皮', '餐飲'),
    at('2026-12-03', 20, '樂購蝦皮', '餐飲'),
    at('2026-12-04', 30, '樂購蝦皮', '家電'),
    at('2026-12-05', 40, '樂購蝦皮', '家電'),
    at('2026-12-06', 50, '樂購蝦皮股份有限公司', null),
    at('2026-12-07', 60, '樂購蝦皮股份有限公司', null),
    at('2026-12-07', 9, '樂購蝦皮', '旅遊', { currency: 'US$' }),
  ]

  it('銀行分在好幾類的店：每一類各一行，先講清楚改了會一起換', () => {
    const v = view(spreadRows)
    const lines = v.categories.map((c) => [c.category, c.shops[0].amount, c.shops[0].count])
    expect(lines).toEqual([
      ['其他', 110, 2],
      ['家電', 70, 2],
      ['餐飲', 30, 2],
    ])
    for (const c of v.categories) {
      expect(c.shops[0]).toMatchObject({ moves: 6, spread: '這家店這個月分在 3 類，改了 6 筆會一起換', bankLabel: '照銀行分的', bankCategory: null, changed: false })
    }
  })

  it('給分散的店定一個類別，全部收到那一類', () => {
    const v = view(spreadRows, rulesOf({ 蝦皮: '日用品' }))
    expect(v.categories.map((c) => [c.category, c.amount, c.count])).toEqual([['日用品', 210, 6]])
    expect(v.categories[0].shops[0]).toMatchObject({ count: 6, moves: 6, spread: null, changed: true, bankLabel: '照銀行分的' })
  })

  it('可以選的類別：自己取的、這個月的、銀行其他的，不重複', () => {
    const rows = [at('2026-12-02', 500, '甲店', '餐飲'), at('2026-12-03', 900, '乙店', '交通')]
    // 「寵物」這個月沒有任何一筆用到；「家電」是銀行的類別，不算自己取的
    const rules = rulesOf({ 別家: '寵物', 又一家: '手作', 第三家: '家電' }, ['餐飲', '旅遊', '家電', '交通'])
    const zh = (a: string, b: string) => a.localeCompare(b, 'zh-Hant')
    expect(view(rows, rules).choices).toEqual([...['寵物', '手作'].sort(zh), '交通', '餐飲', ...['旅遊', '家電'].sort(zh)])
  })
})

describe('keepOrder', () => {
  it('原來的類別留在原位（空掉的也是），新的照新順序接在後面', () => {
    expect(keepOrder(['a', 'b', 'c'], ['c', 'a', 'd'])).toEqual(['a', 'b', 'c', 'd'])
    expect(keepOrder(['a'], ['z', 'a', 'y'])).toEqual(['a', 'z', 'y'])
    expect(keepOrder([], ['b', 'a'])).toEqual(['b', 'a'])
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
