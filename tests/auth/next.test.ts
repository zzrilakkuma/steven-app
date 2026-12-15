import { describe, expect, it } from 'vitest'
import { safeNext } from '@/lib/auth/next'

describe('safeNext', () => {
  it('keeps same-site paths', () => {
    expect(safeNext('/hunt?focus=3')).toBe('/hunt?focus=3')
  })
  it.each([undefined, '', 'hunt', '//evil.com', 'https://evil.com', '/\\evil.com'])('falls back for %s', (v) =>
    expect(safeNext(v)).toBe('/hunt'),
  )
})
