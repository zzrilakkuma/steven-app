import { describe, expect, it } from 'vitest'
import { priceDropText, toRowView, type ListingRow, type MarkRow } from '@/lib/hunt/view'

const dayStart = new Date('2026-12-15T00:00:00Z')
const base = {
  id: 1, sourceId: 's1', placeId: 9, title: 't', url: 'u', price: 17200, priceText: '17200', extraFee: null,
  extraFeeText: null, priceContainText: null, floorText: '3F/7F', areaPing: '10.20', layoutText: '1房1廳',
  address: null, kind: 'whole', outsideWindow: 'stated', regionId: 1, sectionId: 11, posterRole: 'owner', posterText: null, tags: [], photoUrls: ['p1', 'p2'],
  metroName: '南港', metroMeters: 450, lat: 25.0529, lng: 121.6105, elevator: null, genderRestriction: null,
  matched: true, rejectReason: null, detailFailCount: 0, goneStrikes: 0, outOfCriteria: false, isRepost: false,
  firstSeenAt: dayStart, lastSeenAt: dayStart, matchedAt: dayStart, notifiedAt: null, rematchNotifiedAt: null,
  delistedAt: null, delistedNotifiedAt: null,
} as ListingRow
const v = (o: Partial<ListingRow> = {}, mark: MarkRow | null = null, isRepost = false) =>
  toRowView({ ...base, ...o }, mark, { now: dayStart, isRepost })

describe('toRowView', () => {
  it('tags 對外窗要問 only when the detail page never mentions a window', () => {
    const tags = (outsideWindow: string | null) =>
      toRowView({ ...base, outsideWindow } as unknown as ListingRow, null, { now: dayStart, isRepost: false }).tags
    expect(tags('unknown')).toContain('對外窗要問')
    expect(tags('stated')).not.toContain('對外窗要問')
    expect(tags(null)).not.toContain('對外窗要問')
  })

  it('a suite has no layout on 591, so the row says 獨立套房', () => {
    const suite = { ...base, kind: 'suite', layoutText: '' } as unknown as ListingRow
    expect(toRowView(suite, null, { now: dayStart, isRepost: false }).layoutText).toBe('獨立套房')
    expect(toRowView(base as unknown as ListingRow, null, { now: dayStart, isRepost: false }).layoutText).toBe('1房1廳')
  })

  it('formats basics', () => {
    const r = v()
    expect(r.priceText).toBe('17,200')
    expect(r.areaText).toBe('10.2坪')
    expect(v({ areaPing: '12' }).areaText).toBe('12坪')
    expect(r.sectionName).toBe('南港')
    expect(r.photo).toBe('p1')
    expect(r.posterText).toBe('屋主')
    expect(v({ posterRole: 'agent' }).posterText).toBe('仲介・可能有服務費')
    expect(r.status).toBe('none')
    expect(v({}, { placeId: 9, status: 'favorite', stars: 4, note: 'n', updatedAt: dayStart }).stars).toBe(4)
  })

  it('totalText adds extra fee; elevator passes through', () => {
    expect(v().totalText).toBe('17,200')
    expect(v({ extraFee: 1500 }).totalText).toBe('18,700')
    expect(v({ price: null, priceText: null, extraFee: 1500 }).totalText).toBe('')
    expect(v().elevator).toBeNull()
    expect(v({ elevator: false }).elevator).toBe(false)
  })

  it('whereText branches', () => {
    const noCoords = { lat: null, lng: null }
    expect(v().whereText).toBe('離南港車站 350 公尺')
    expect(v(noCoords).whereText).toBe('捷運南港站 步行 6 分')
    expect(v({ ...noCoords, metroName: '捷運南港展覽館站' }).whereText).toBe('捷運南港展覽館站 步行 6 分')
    expect(v({ ...noCoords, metroName: null }).whereText).toBeNull()
    expect(v({ ...noCoords, metroMeters: null }).whereText).toBe('捷運南港站')
    expect(v({ sectionId: 27, lat: 25.055, lng: 121.6175 }).whereText).toBe('離南港車站 1.1 公里')
    expect(v({ sectionId: 27, lat: null, lng: null, metroName: '汐止' }).whereText).toBe('捷運汐止站 步行 6 分')
  })

  it('tags in fixed order', () => {
    expect(v().tags).toEqual(['新'])
    expect(v({ matchedAt: new Date('2026-12-14T00:00:00Z') }).tags).toEqual([])
    expect(v({}, null, true).tags).toEqual(['重新刊登'])
    expect(
      v({
        rematchNotifiedAt: dayStart, delistedAt: dayStart, outOfCriteria: true, layoutText: '2房1廳',
        tags: ['可開伙'], posterRole: 'agent',
      }).tags,
    ).toEqual(['新', '降價後符合', '已下架', '已超過條件', '2房', '可開伙', '仲介'])
    expect(v({ rematchNotifiedAt: new Date('2026-12-14T00:00:00Z') }).tags).not.toContain('降價後符合')
  })

  it('位置要查：符合但 591 沒給座標', () => {
    expect(v({ matched: true, lat: null, lng: null }).tags).toContain('位置要查')
    expect(v({ matched: true, lat: 25.05, lng: 121.6 }).tags).not.toContain('位置要查')
    expect(v({ matched: false, lat: null, lng: null }).tags).not.toContain('位置要查')
  })

  it('overBudget', () => {
    expect(v().overBudget).toBe(false)
    expect(v({ price: 22000, extraFee: 500 }).overBudget).toBe(true)
  })
})

describe('priceDropText', () => {
  it('formats drop with percent and Taiwan date', () => {
    expect(priceDropText({ from: 17800, to: 17200, at: new Date('2026-12-09T03:00:00Z') })).toBe('17,800 → 17,200（-3.4%）・12/09')
    // UTC 20:00 已是台灣隔天
    expect(priceDropText({ from: 20000, to: 18000, at: new Date('2026-12-09T20:00:00Z') })).toBe('20,000 → 18,000（-10.0%）・12/10')
  })
})

describe('foundText', () => {
  it('is the Taiwan calendar date the listing reached Steven: the later of match and push', () => {
    const at = (matchedAt: string, notifiedAt: string | null) =>
      toRowView({ ...base, matchedAt: new Date(matchedAt), notifiedAt: notifiedAt ? new Date(notifiedAt) : null } as ListingRow, null, { now: dayStart, isRepost: false }).foundText
    expect(at('2026-12-17T15:30:00Z', null)).toBe('12/17') // 台灣 23:30
    expect(at('2026-12-17T16:30:00Z', null)).toBe('12/18') // 台灣 00:30
    expect(at('2026-12-17T16:30:00Z', '2026-12-18T00:07:00Z')).toBe('12/18')
    expect(toRowView({ ...base, matchedAt: null } as ListingRow, null, { now: dayStart, isRepost: false }).foundText).toBeNull()
  })

  it('adds the year when the listing was found in another Taiwan calendar year', () => {
    const at = (matchedAt: string, now: string) =>
      toRowView({ ...base, matchedAt: new Date(matchedAt) } as ListingRow, null, { now: new Date(now), isRepost: false }).foundText
    expect(at('2026-12-24T03:00:00Z', '2026-12-31T15:59:00Z')).toBe('12/24') // 台灣 12/31 23:59
    expect(at('2026-12-24T03:00:00Z', '2026-12-31T16:00:00Z')).toBe('2026/12/24') // 台灣 1/1 00:00
    expect(at('2026-12-31T17:00:00Z', '2026-12-31T18:00:00Z')).toBe('1/1') // 1/1 凌晨找到、08:00 前看
  })
})
