import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ParseError } from '@/lib/591/types'
import { parseListPage, parsePrice } from '@/lib/591/listPage'

const fixture = (name: string) =>
  readFileSync(path.join(__dirname, '..', 'fixtures', '591', `${name}.html`), 'utf8')

describe('parseListPage', () => {
  it('parses taipei page 1', () => {
    const { total, items } = parseListPage(fixture('list-taipei-p1'))
    expect(items.length).toBeGreaterThanOrEqual(1)
    expect(items.length).toBeLessThanOrEqual(30)
    expect(total).toBeGreaterThan(0)
    const ids = items.map((i) => i.sourceId)
    expect(new Set(ids).size).toBe(ids.length)
    for (const i of items) expect([4, 7, 11]).toContain(i.sectionId)
    expect(items[0].url).toMatch(/^https:\/\/rent\.591\.com\.tw\/\d+/)
    expect(typeof items[0].price).toBe('number')
  })

  it('parses xizhi page', () => {
    const { items } = parseListPage(fixture('list-xizhi-p1'))
    expect(items.length).toBeGreaterThan(0)
    for (const i of items) expect(i.sectionId).toBe(27)
  })

  it('extracts surrounding metro', () => {
    const { items } = parseListPage(fixture('list-taipei-p1'))
    const metro = items.filter((i) => i.surrounding.kind === 'metro')
    expect(metro.length).toBeGreaterThan(0)
    for (const i of metro) {
      expect(i.surrounding.name).not.toBeNull()
      expect(i.surrounding.name!.startsWith('距')).toBe(false)
      expect(typeof i.surrounding.meters).toBe('number')
    }
  })

  it('maps poster role', () => {
    const { items } = parseListPage(fixture('list-taipei-p1'))
    const roles = new Set(items.map((i) => i.posterRole))
    expect(roles.has('owner')).toBe(true)
    expect(roles.has('agent')).toBe(true)
  })

  it('returns empty items for the empty-result page without throwing', () => {
    const { items } = parseListPage(fixture('list-taipei-p2'))
    expect(items).toEqual([])
  })

  it('throws ParseError on blocked page', () => {
    expect(() => parseListPage(fixture('blocked'))).toThrow(ParseError)
  })
})

describe('parsePrice', () => {
  it('parses prices', () => {
    expect(parsePrice('18,000')).toBe(18000)
    expect(parsePrice('18000')).toBe(18000)
    expect(parsePrice('')).toBeNull()
    expect(parsePrice('面議')).toBeNull()
  })
})

describe('parseListPage structure checks (synthetic HTML)', () => {
  const page = (state: unknown) =>
    `<html><script>window.__NUXT__=(function(){return ${JSON.stringify(state)}}())</script></html>`
  const row = (over: Record<string, unknown> = {}) => ({
    id: 1, price: '10,000', sectionid: 4, regionid: 1, ...over,
  })
  const withList = (list: Record<string, unknown>) => page({ pinia: { 'rent-list': list } })

  it('throws when __NUXT__ has no rent-list', () => {
    expect(() => parseListPage(page({ pinia: {} }))).toThrow(ParseError)
  })

  it('throws when dataList is not an array', () => {
    expect(() => parseListPage(withList({ total: 1, dataList: {} }))).toThrow(ParseError)
  })

  it('accepts missing topDataList and empty dataList', () => {
    expect(parseListPage(withList({ total: 0, dataList: [] }))).toEqual({ total: 0, items: [] })
  })

  it('skips the short ad card in topDataList but keeps full-shape top rows', () => {
    // 2026-12-15 實測：置頂的廣告卡沒有 regionid/sectionid，同一間也在 dataList 裡
    const ad = { id: 7, price: '9,000', title: '廣告卡', address: '信義區-中坡南路' }
    const html = withList({ total: 2, topDataList: [ad, row({ id: 5 })], dataList: [row({ id: 7 }), row({ id: 8 })] })
    expect(parseListPage(html).items.map((i) => i.sourceId)).toEqual(['5', '7', '8'])
  })

  it('reads kind: 1 whole, 2 suite, anything else other', () => {
    const html = withList({ total: 3, dataList: [row({ id: 1, kind: 1 }), row({ id: 2, kind: 2 }), row({ id: 3, kind: 3 })] })
    expect(parseListPage(html).items.map((i) => i.kind)).toEqual(['whole', 'suite', 'other'])
  })

  it('throws naming the row index and field when a row misses its id', () => {
    const html = withList({ total: 2, dataList: [row(), row({ id: undefined })] })
    expect(() => parseListPage(html)).toThrow(/第 1 筆.*id/)
  })

  it('throws when price, sectionid or regionid is missing or non-numeric', () => {
    for (const over of [{ price: undefined }, { price: 10000 }, { sectionid: 'x' }, { regionid: undefined }]) {
      expect(() => parseListPage(withList({ total: 1, dataList: [row(over)] }))).toThrow(ParseError)
    }
  })

  it('throws when total is missing', () => {
    expect(() => parseListPage(withList({ dataList: [row()] }))).toThrow(/total/)
  })

  it('keeps rows with empty or non-numeric price and sets price null', () => {
    const html = withList({
      total: 3,
      dataList: [row(), row({ id: 2, price: '' }), row({ id: 3, price: '面議' })],
    })
    const { items } = parseListPage(html)
    expect(items.map((i) => i.price)).toEqual([10000, null, null])
    expect(items[1].priceText).toBe('')
    expect(items[2].priceText).toBe('面議')
  })

  it('accepts total as a numeric string but rejects non-numeric', () => {
    expect(parseListPage(withList({ total: '10', dataList: [row()] })).total).toBe(10)
    expect(() => parseListPage(withList({ total: 'abc', dataList: [row()] }))).toThrow(ParseError)
  })
})
