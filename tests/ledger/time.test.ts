import { describe, expect, it } from 'vitest'
import { taipeiDate } from '@/lib/time'

describe('taipeiDate', () => {
  it('reads the Taipei calendar day', () => {
    expect(taipeiDate(new Date('2026-12-18T02:00:00Z'))).toBe('2026-12-18')
  })
  it('rolls a late UTC instant into the next Taipei day', () => {
    expect(taipeiDate(new Date('2026-12-17T16:30:00Z'))).toBe('2026-12-18')
    expect(taipeiDate(new Date('2026-12-31T16:00:00Z'))).toBe('2027-01-01')
  })
})
