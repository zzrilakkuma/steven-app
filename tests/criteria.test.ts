import { describe, expect, it } from 'vitest'
import {
  NANGANG_STATION,
  detailStage,
  distanceMeters,
  entryFloor,
  isRooftop,
  listStage,
  metersToStation,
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
  outsideWindow: 'stated',
  photoUrls: [],
  nearestMetro: null,
  gone: false,
  ...o,
})
const fail = (reason: string) => ({ ok: false, reason })
const XIKE_STATION = NANGANG_STATION
const atMeters = (m: number) => ({
  lat: XIKE_STATION.lat + m / 111_195,
  lng: XIKE_STATION.lng,
})

describe('listStage', () => {
  it('全部符合 ok', () => expect(listStage(item())).toEqual({ ok: true }))
  it.each([['1房1廳'], ['1房2廳'], ['2房1廳'], ['3房2廳'], ['2房0廳'], ['1房1廳1衛']])('格局 %s ok', (l) =>
    expect(listStage(item({ layoutText: l }))).toEqual({ ok: true }),
  )
  it('一房沒有廳不收', () =>
    expect(listStage(item({ layoutText: '1房0廳' }))).toEqual(fail('一房沒有廳')))
  it('格局看不出房數', () =>
    expect(listStage(item({ layoutText: '開放式格局' }))).toEqual(fail('格局看不出房數')))
  it('租金', () => {
    expect(listStage(item({ price: 22000 }))).toEqual({ ok: true })
    expect(listStage(item({ price: 22001 }))).toEqual(fail('租金加管理費超過 22,000'))
    expect(listStage(item({ price: null }))).toEqual(fail('看不出租金'))
  })
  it('租金要加上管理費', () => {
    expect(listStage(item({ price: 21000, extraFee: 1000 }))).toEqual({ ok: true })
    expect(listStage(item({ price: 21998, extraFee: 500 }))).toEqual(fail('租金加管理費超過 22,000'))
  })
  it.each([['中信小紀分租雅房有附家具'], ['共居生活，近松山'], ['合租大空間，近捷運']])('分租：%s', (title) =>
    expect(listStage(item({ title }))).toEqual(fail('標題寫分租')))
  it.each([['可代收垃圾可合租可煮飯'], ['獨立門戶非分租'], ['非頂加，採光好']])('不誤擋：%s', (title) =>
    expect(listStage(item({ title }))).toEqual({ ok: true }))
  it('用整層坪數刊登的分租：每坪租金低得不合理', () => {
    expect(listStage(item({ price: 9000, areaPing: 40, layoutText: '3房2廳' }))).toEqual(fail('租金低得像分租'))
    expect(listStage(item({ price: 15000, areaPing: 28, layoutText: '2房2廳' }))).toEqual({ ok: true })
  })
  it.each([['12/13已租出去了'], ['#汐科站獨立套房(已收定暫停帶看)'], ['暫不帶看東方山河']])('已租出：%s', (title) =>
    expect(listStage(item({ title }))).toEqual(fail('標題寫已租出或暫停帶看')))
  it('頂樓加蓋一律不收，標題寫的也算', () => {
    expect(listStage(item({ floorText: '頂樓加蓋/5F' }))).toEqual(fail('頂樓加蓋'))
    expect(listStage(item({ title: '近南港展覽館2房優質頂家', floorText: '6F/6F' }))).toEqual(fail('頂樓加蓋'))
    expect(listStage(item({ title: '龍安公寓頂佳~6樓', floorText: '5F/5F' }))).toEqual(fail('頂樓加蓋'))
  })
  it('坪數', () => {
    expect(listStage(item({ areaPing: 10 }))).toEqual({ ok: true })
    expect(listStage(item({ areaPing: 9.9 }))).toEqual(fail('不到 10 坪'))
    expect(listStage(item({ areaPing: null }))).toEqual(fail('看不出坪數'))
  })
  it('沒有租金補貼標記也收', () =>
    expect(listStage(item({ tags: ['近捷運'] }))).toEqual({ ok: true }))
  it('獨立套房：12 坪以上，不看格局也不看能不能開伙', () => {
    const suite = (areaPing: number) => listStage(item({ kind: 'suite', layoutText: '', tags: [], areaPing }))
    expect(suite(12)).toEqual({ ok: true })
    expect(suite(11.9)).toEqual(fail('套房不到 12 坪'))
  })
  it('分租、雅房等其他類型不收', () =>
    expect(listStage(item({ kind: 'other' }))).toEqual(fail('不是整層住家或獨立套房')))
  it('地區', () =>
    expect(listStage(item({ sectionId: 5 }))).toEqual(fail('不在指定地區')))
  it('汐止區可通過列表階段', () =>
    expect(listStage(item({ sectionId: 27 }))).toEqual({ ok: true }))
  it('依序回傳第一個失敗', () =>
    expect(listStage(item({ layoutText: '1房0廳', price: null }))).toEqual(
      fail('一房沒有廳'),
    ))
})

describe('detailStage', () => {
  const ok = { ok: true }
  const near = atMeters(100)
  const far = fail('離南港車站超過 2 公里')
  it('離南港車站 2 公里內，哪一區都一樣', () => {
    expect(detailStage(item({ sectionId: 27 }), detail(atMeters(1980)))).toEqual(ok)
    expect(detailStage(item({ sectionId: 27 }), detail(atMeters(2020)))).toEqual(far)
    expect(detailStage(item({ sectionId: 11 }), detail({ lat: 25.055, lng: 121.6175 }))).toEqual(ok) // 南港展覽館
    expect(detailStage(item({ sectionId: 11 }), detail({ lat: 25.0405, lng: 121.6145 }))).toEqual(ok) // 往中研院方向 1.6 公里
    expect(detailStage(item({ sectionId: 11 }), detail({ lat: 25.0345, lng: 121.6165 }))).toEqual(far) // 中研院
    expect(detailStage(item({ sectionId: 27 }), detail({ lat: 25.0674, lng: 121.6607 }))).toEqual(far) // 汐止站
    expect(detailStage(item({ sectionId: 10 }), detail({ lat: 25.0671, lng: 121.6116 }))).toEqual(ok) // 東湖站 1.6 公里
    expect(detailStage(item({ sectionId: 10 }), detail({ lat: 25.0727, lng: 121.6071 }))).toEqual(far) // 葫洲站 2.2 公里
  })
  it('591 沒給座標：南港區照收，別區不收', () => {
    expect(detailStage(item({ sectionId: 11 }), detail())).toEqual(ok)
    expect(detailStage(item({ sectionId: 27 }), detail())).toEqual(fail('沒有座標'))
  })
  it('沒電梯最多 4 樓，電梯不明也當沒有', () => {
    const at = (floorText: string, elevator: ListingDetail['elevator'], tags: string[] = []) =>
      detailStage(item({ floorText, tags }), detail({ ...near, elevator }))
    expect(at('4F/5F', 'no')).toEqual(ok)
    expect(at('5F/5F', 'no')).toEqual(fail('沒有電梯，超過 4 樓'))
    expect(at('5F/5F', 'unknown')).toEqual(fail('電梯不明，超過 4 樓'))
    expect(at('16F/26F', 'yes')).toEqual(ok)
    expect(at('16F/26F', 'unknown', ['有電梯'])).toEqual(ok)
    expect(at('', 'no')).toEqual(fail('沒有電梯，樓層不明'))
  })
  it('寫明沒有對外窗才擋，沒提到照收', () => {
    expect(detailStage(item(), detail({ ...near, outsideWindow: 'none' }))).toEqual(fail('沒有對外窗'))
    expect(detailStage(item(), detail({ ...near, outsideWindow: 'unknown' }))).toEqual(ok)
  })
  it('性別', () => {
    expect(detailStage(item(), detail({ ...near, genderRestriction: 'female' }))).toEqual(fail('限女'))
    expect(detailStage(item(), detail({ ...near, genderRestriction: 'male' }))).toEqual(fail('限男'))
    expect(detailStage(item(), detail({ ...near, genderRestriction: 'unknown' }))).toEqual({ ok: true })
  })
})

describe('helpers', () => {
  it.each([['3F/4F', 3], ['整棟/1F', 1], ['1F~2F/2F', 1], ['B1/5F', 1], ['B3~5F/5F', 5], ['', null]])('entryFloor %s', (t, n) =>
    expect(entryFloor(t)).toBe(n))
  it('metersToStation', () => expect(Math.round(metersToStation({ lat: 25.055, lng: 121.6175 }) / 100)).toBe(11)) // 南港展覽館
  it('walkMinutes', () => expect(walkMinutes(688)).toBe(9))
  it('overBudget', () => {
    expect(overBudget(item({ price: 21200, extraFee: 1200 }))).toBe(true)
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
