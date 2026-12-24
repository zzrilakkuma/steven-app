import { expect, it } from 'vitest'
import { huntHref } from '@/lib/hunt/href'

it('leaves defaults out of the hunt url and keeps tab, sort and focus together', () => {
  expect(huntHref({ tab: 'all', sort: 'newest' })).toBe('/hunt')
  expect(huntHref({ tab: 'all', sort: 'area' })).toBe('/hunt?sort=area')
  expect(huntHref({ tab: 'favorites', sort: 'price', focus: 12 })).toBe('/hunt?tab=favorites&sort=price&focus=12')
  expect(huntHref({ tab: 'map', sort: 'price' })).toBe('/hunt?tab=map&sort=price')
})
