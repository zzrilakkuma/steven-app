import { describe, expect, it } from 'vitest'
import { safeNext } from '@/lib/auth/next'

describe('safeNext', () => {
  it('keeps same-site paths', () => {
    expect(safeNext('/hunt?focus=3')).toBe('/hunt?focus=3')
    expect(safeNext('/hunt/l/3#a')).toBe('/hunt/l/3#a')
  })
  it.each([
    undefined, '', 'hunt', '//evil.com', 'https://evil.com', '/\\evil.com',
    '/\t/evil.com', '/\n/evil.com', '/\r/evil.com', '/\u0000/evil.com', '/\u007f/x', '/\\\\evil.com', '/a\\b', '/.//evil.com', '/..//evil.com', '/a/..//evil.com',
  ])('falls back for %j', (v) => expect(safeNext(v)).toBe('/hunt'))
})
