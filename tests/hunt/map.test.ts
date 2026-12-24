import { describe, expect, it } from 'vitest'
import { dotKind, nearest, toSpots } from '@/lib/hunt/map'
import type { ListingRowView } from '@/lib/hunt/view'

const row = (o: Partial<ListingRowView>): ListingRowView => ({
  listingId: 1, placeId: 1, sourceId: 's', title: 't', url: 'u', photo: null, priceText: '17,200', totalText: '17,200',
  elevator: null, areaText: '10坪', floorText: '3F/7F', layoutText: '1房1廳', sectionName: '南港', whereText: null,
  at: { lat: 25.0529, lng: 121.607 }, posterText: '', tags: [], foundText: '12/18', overBudget: false, status: 'none', stars: null, note: null,
  ...o,
})

describe('toSpots', () => {
  it('puts listings at the same address on one spot, in list order', () => {
    const { spots, unplaced } = toSpots([
      row({ placeId: 1, at: { lat: 25.04377, lng: 121.62181 } }),
      row({ placeId: 2, at: { lat: 25.0675, lng: 121.6178 } }),
      row({ placeId: 3, at: { lat: 25.04377, lng: 121.62181 } }),
    ])
    expect(spots.map((s) => s.rows.map((r) => r.placeId))).toEqual([[1, 3], [2]])
    expect(unplaced).toBe(0)
  })

  it('leaves out what is dismissed, off 591 or no longer within the criteria', () => {
    const { spots, unplaced } = toSpots([
      row({ status: 'dismissed' }),
      row({ tags: ['已下架'], status: 'favorite' }),
      row({ tags: ['新', '已超過條件'] }),
      row({ tags: ['已下架'], at: null }),
    ])
    expect(spots).toEqual([])
    expect(unplaced).toBe(0)
  })

  it('counts matching listings 591 gave no position for', () => {
    const { spots, unplaced } = toSpots([row({ placeId: 1 }), row({ placeId: 2, at: null, tags: ['位置要查'] })])
    expect(spots).toHaveLength(1)
    expect(unplaced).toBe(1)
  })
})

describe('dotKind', () => {
  const a = row({ placeId: 1 })
  const b = row({ placeId: 2 })
  const fav = row({ placeId: 3, status: 'favorite' })
  it('is unseen until every listing on the spot was opened', () => {
    expect(dotKind([a, b], new Set([1]))).toBe('unseen')
    expect(dotKind([a, b], new Set([1, 2]))).toBe('seen')
  })
  it('a favorite needs no opening, but does not hide an unseen neighbour', () => {
    expect(dotKind([fav], new Set())).toBe('favorite')
    expect(dotKind([fav, a], new Set())).toBe('unseen')
    expect(dotKind([fav, a], new Set([1]))).toBe('favorite')
  })
})

describe('nearest', () => {
  const items = [{ id: 'a', point: { x: 0, y: 0 } }, { id: 'b', point: { x: 20, y: 0 } }]
  it('picks the closest dot when touch areas overlap, and nothing on empty ground', () => {
    expect(nearest(items, { x: 11, y: 0 }, 24)?.id).toBe('b')
    expect(nearest(items, { x: 9, y: 0 }, 24)?.id).toBe('a')
    expect(nearest(items, { x: 60, y: 0 }, 24)).toBeNull()
  })
})
