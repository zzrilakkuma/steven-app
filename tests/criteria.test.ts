import { describe, expect, it } from 'vitest'
import {
  XIKE_STATION,
  detailStage,
  distanceMeters,
  isRooftop,
  listStage,
  overBudget,
  walkMinutes,
} from '@/lib/criteria'
import type { ListItem, ListingDetail } from '@/lib/591/types'

const item = (o: Partial<ListItem> = {}): ListItem => ({
  sourceId: '1',
  title: 't',
  url: 'u',
  price: 15000,
  priceText: '15,000',
  priceContainText: null,
  extraFee: null,
  extraFeeText: null,
  floorText: '3F/5F',
  areaPing: 12,
  layoutText: '1房1廳',
  kind: 'whole',
  address: 'a',
  regionId: 1,
  sectionId: 4,
  posterRole: 'owner',
  posterText: '',
  tags: ['租金補貼'],
  photoUrls: [],
  surrounding: { kind: null, name: null, meters: null },
  ...o,
})
const detail = (o: Partial<ListingDetail> = {}): ListingDetail => ({
  lat: null,
  lng: null,
  elevator: 'yes',
  genderRestriction: 'none',
  photoUrls: [],
  nearestMetro: null,
  gone: false,
  ...o,
})
const fail = (reason: string) => ({ ok: false, reason })
const atMeters = (m: number) => ({
  lat: XIKE_STATION.lat + m / 111_195,
  lng: XIKE_STATION.lng,
})

describe('listStage', () => {
  it('全部符合 ok', () => expect(listStage(item())).toEqual({ ok: true }))
  it.each([['1房1廳'], ['2房1廳'], ['3房2廳'], ['2房0廳'], ['1房1廳1衛']])('格局 %s ok', (l) =>
    expect(listStage(item({ layoutText: l }))).toEqual({ ok: true }),
  )
  it.each([['1房0廳'], ['1房2廳']])('格局 %s 拒', (l) =>
    expect(listStage(item({ layoutText: l }))).toEqual(fail('格局不是一房一廳')),
  )
  it('格局看不出房數', () =>
    expect(listStage(item({ layoutText: '開放式格局' }))).toEqual(fail('格局看不出房數')))
  it('租金', () => {
    expect(listStage(item({ price: 18000 }))).toEqual({ ok: true })
    expect(listStage(item({ price: 18001 }))).toEqual(fail('租金超過 18,000'))
    expect(listStage(item({ price: null }))).toEqual(fail('看不出租金'))
  })
  it('租金只看租金本身，雜費不計入', () => {
    const x = item({ price: 17200, extraFee: 1200 })
    expect(listStage(x)).toEqual({ ok: true })
    expect(overBudget(x)).toBe(true)
  })
  it('坪數', () => {
    expect(listStage(item({ areaPing: 10 }))).toEqual({ ok: true })
    expect(listStage(item({ areaPing: 9.9 }))).toEqual(fail('不到 10 坪'))
    expect(listStage(item({ areaPing: null }))).toEqual(fail('看不出坪數'))
  })
  it('沒有租金補貼標記也收', () =>
    expect(listStage(item({ tags: ['近捷運'] }))).toEqual({ ok: true }))
  it('獨立套房：能開伙才收，不看格局', () => {
    expect(listStage(item({ kind: 'suite', layoutText: '', tags: ['可開伙'] }))).toEqual({ ok: true })
    expect(listStage(item({ kind: 'suite', layoutText: '', tags: ['近捷運'] }))).toEqual(fail('套房不能開伙'))
    expect(listStage(item({ kind: 'suite', layoutText: '', tags: ['可開伙'], areaPing: 9 }))).toEqual(fail('不到 10 坪'))
  })
  it('分租、雅房等其他類型不收', () =>
    expect(listStage(item({ kind: 'other' }))).toEqual(fail('不是整層住家或獨立套房')))
  it('地區', () =>
    expect(listStage(item({ sectionId: 5 }))).toEqual(fail('不在指定地區')))
  it('汐止區可通過列表階段', () =>
    expect(listStage(item({ sectionId: 27 }))).toEqual({ ok: true }))
  it('依序回傳第一個失敗', () =>
    expect(listStage(item({ layoutText: '1房0廳', price: null }))).toEqual(
      fail('格局不是一房一廳'),
    ))
})

describe('detailStage', () => {
  it('汐止距離', () => {
    const x = item({ sectionId: 27 })
    expect(detailStage(x, detail(atMeters(1150)))).toEqual({ ok: true })
    expect(detailStage(x, detail(atMeters(1250)))).toEqual(fail('離汐科站超過 1.2 公里'))
    expect(detailStage(x, detail())).toEqual(fail('汐止物件沒有座標'))
  })
  it('台北物件不需座標', () =>
    expect(detailStage(item(), detail())).toEqual({ ok: true }))
  it('頂加電梯', () => {
    const r = item({ floorText: '頂樓加蓋/5F' })
    expect(detailStage(r, detail({ elevator: 'yes' }))).toEqual({ ok: true })
    expect(detailStage(r, detail({ elevator: 'no' }))).toEqual(fail('頂加沒有電梯'))
    expect(detailStage(r, detail({ elevator: 'unknown' }))).toEqual(fail('頂加電梯不明'))
  })
  it('非頂加不看電梯', () =>
    expect(detailStage(item(), detail({ elevator: 'no' }))).toEqual({ ok: true }))
  it('性別', () => {
    expect(detailStage(item(), detail({ genderRestriction: 'female' }))).toEqual(fail('限女'))
    expect(detailStage(item(), detail({ genderRestriction: 'male' }))).toEqual(fail('限男'))
    expect(detailStage(item(), detail({ genderRestriction: 'unknown' }))).toEqual({ ok: true })
  })
})

describe('helpers', () => {
  it('walkMinutes', () => expect(walkMinutes(688)).toBe(9))
  it('overBudget', () => {
    expect(overBudget(item({ price: 17200, extraFee: 1200 }))).toBe(true)
    expect(overBudget(item({ price: 17000, extraFee: 1000 }))).toBe(false)
  })
  it('isRooftop', () => {
    expect(isRooftop('頂層加蓋/6F')).toBe(true)
    expect(isRooftop('頂樓加蓋/5F')).toBe(true)
    expect(isRooftop('3F/5F')).toBe(false)
  })
  it('distanceMeters 已知距離：台北車站到台北101約 5.0 公里', () => {
    const d = distanceMeters({ lat: 25.0478, lng: 121.5170 }, { lat: 25.0340, lng: 121.5645 })
    expect(d).toBeGreaterThan(4_900)
    expect(d).toBeLessThan(5_400)
  })
  it('distanceMeters', () =>
    expect(Math.round(distanceMeters(XIKE_STATION, atMeters(1000)))).toBe(1000))
})
