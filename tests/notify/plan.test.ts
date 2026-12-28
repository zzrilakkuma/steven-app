import { describe, it, expect } from 'vitest'
import { taipeiHour, huntDayStart, isQuiet } from '@/lib/time'
import { planPushes, listingSummary, type NotifyEvent } from '@/lib/notify/plan'

// 台灣時間 -> UTC Date（台灣 = UTC+8）
const tw = (d: number, h: number, m = 0) => new Date(Date.UTC(2026, 11, d, h - 8, m))
const quiet = { start: 23, end: 8 }
const ev = (id: number, kind: NotifyEvent['kind'] = 'new'): NotifyEvent => ({ kind, listingId: id, summary: `s${id}` })
const evs = (n: number, kind: NotifyEvent['kind'] = 'new', from = 1) =>
  Array.from({ length: n }, (_, i) => ev(from + i, kind))

describe('time', () => {
  it('taipeiHour 不受主機時區影響', () => {
    expect(taipeiHour(new Date(Date.UTC(2026, 11, 10, 16, 0)))).toBe(0)
    expect(taipeiHour(new Date(Date.UTC(2026, 11, 10, 0, 0)))).toBe(8)
  })
  it('isQuiet', () => {
    expect(isQuiet(tw(11, 22, 59))).toBe(false)
    expect(isQuiet(tw(11, 23, 0))).toBe(true)
    expect(isQuiet(tw(11, 7, 59))).toBe(true)
    expect(isQuiet(tw(11, 8, 0))).toBe(false)
  })
  it('huntDayStart', () => {
    expect(huntDayStart(tw(11, 7, 30)).toISOString()).toBe(tw(10, 8).toISOString())
    expect(huntDayStart(tw(11, 9, 0)).toISOString()).toBe(tw(11, 8).toISOString())
  })
})

describe('planPushes', () => {
  it('白天 2 個 new', () => {
    const r = planPushes(tw(11, 14), evs(2), [], quiet)
    expect(r.hold).toEqual([])
    expect(r.send).toHaveLength(2)
    expect(r.send[0]).toEqual({ title: '新物件', body: 's1', url: '/hunt?focus=1', listingIds: [1], items: [{ listingId: 1, kind: 'new' }] })
  })
  // Steven 2026-12-11 定的：2、3 間各推一則，4 間以上才合併。改門檻前先問他。
  it('白天 3 個 new 還是各推一則', () => {
    const r = planPushes(tw(11, 14), evs(3), [], quiet)
    expect(r.send.map((m) => m.title)).toEqual(['新物件', '新物件', '新物件'])
  })
  it('白天 4 個 new 合併', () => {
    const r = planPushes(tw(11, 14), evs(4), [], quiet)
    expect(r.send).toHaveLength(1)
    expect(r.send[0].title).toBe('這小時有 4 間新的')
    expect(r.send[0].url).toBe('/hunt')
    expect(r.send[0].listingIds).toEqual([1, 2, 3, 4])
  })
  it('夜間全部扣住', () => {
    const f = [...evs(3), ev(9, 'delisted')]
    const r = planPushes(tw(11, 2), f, [], quiet)
    expect(r.send).toEqual([])
    expect(r.hold).toEqual(f)
  })
  it('08:00 held 5 個 + fresh 1 個', () => {
    const r = planPushes(tw(11, 8, 5), [ev(10)], evs(5), quiet)
    expect(r.send).toHaveLength(2)
    expect(r.send[0].title).toBe('昨晚有 5 間新的')
    expect(r.send[0].listingIds).toEqual([1, 2, 3, 4, 5])
    expect(r.send[1].listingIds).toEqual([10])
    expect(r.hold).toEqual([])
  })
  it('非 08:00 的白天仍送出 held', () => {
    const r = planPushes(tw(11, 14), [], evs(3), quiet)
    expect(r.send).toHaveLength(1)
    expect(r.send[0].title).toBe('之前有 3 間新的')
    const one = planPushes(tw(11, 14), [], [ev(7)], quiet)
    expect(one.send).toEqual([{ title: '新物件', body: 's7', url: '/hunt?focus=7', listingIds: [7], items: [{ listingId: 7, kind: 'new' }] }])
  })
  it('08:00 整點的 held 用「昨晚」，其他時段用「之前」', () => {
    expect(planPushes(tw(11, 8, 59), [], evs(2), quiet).send[0].title).toBe('昨晚有 2 間新的')
    expect(planPushes(tw(11, 9, 7), [], evs(2), quiet).send[0].title).toBe('之前有 2 間新的')
    expect(planPushes(tw(11, 7, 59), [], evs(2), { start: 23, end: 7 }).send[0].title).toBe('昨晚有 2 間新的')
  })
  it('held 混合：delisted 各自一則', () => {
    const r = planPushes(tw(11, 8), [], [ev(1), ev(2, 'rematch'), ev(3, 'delisted')], quiet)
    expect(r.send.map((m) => m.title)).toEqual(['昨晚有 2 間新的', '收藏的物件下架了'])
  })
  it('rematch 與 delisted 標題', () => {
    const r = planPushes(tw(11, 14), [ev(1, 'rematch'), ev(2, 'delisted')], [], quiet)
    expect(r.send.map((m) => m.title)).toEqual(['降價後符合', '收藏的物件下架了'])
  })
  it('new+rematch 合計超過 3 則合併，delisted 仍個別', () => {
    const r = planPushes(tw(11, 14), [ev(1), ev(2), ev(3, 'rematch'), ev(4, 'rematch'), ev(5, 'delisted')], [], quiet)
    expect(r.send.map((m) => m.title)).toEqual(['這小時有 4 間新的', '收藏的物件下架了'])
  })
  it('標題與內文不含驚嘆號', () => {
    const r = planPushes(tw(11, 8), [...evs(4, 'new', 20), ev(30, 'rematch'), ev(31, 'delisted')], [...evs(5), ev(40, 'delisted')], quiet)
    for (const m of r.send) expect(m.title + m.body).not.toMatch(/[！!]/)
  })
})

describe('listingSummary', () => {
  it('格式', () => {
    expect(listingSummary({ sectionName: '松山區', price: 17200, areaPing: 10.2, floorText: '3F/7F' }))
      .toBe('松山區 17,200 元/月・10.2坪，3F/7F')
  })
})
