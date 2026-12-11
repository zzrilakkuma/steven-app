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
