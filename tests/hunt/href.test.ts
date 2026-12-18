import { expect, it } from 'vitest'
import { huntHref } from '@/lib/hunt/href'

it('leaves defaults out of the hunt url and keeps tab, sort and focus together', () => {
  expect(huntHref({ tab: 'today', sort: 'newest' })).toBe('/hunt')
  expect(huntHref({ tab: 'before', sort: 'newest' })).toBe('/hunt?tab=before')
  expect(huntHref({ tab: 'favorites', sort: 'price', focus: 12 })).toBe('/hunt?tab=favorites&sort=price&focus=12')
})
