import { describe, expect, it } from 'vitest'
import { SESSION_MAX_AGE_S, isPublicPath, signSession, verifySession } from '@/lib/auth/session'

const SECRET = 'a'.repeat(32)
const NOW = new Date('2026-12-15T00:00:00Z')

describe('session token', () => {
  it('sign then verify is true', async () => {
    const t = await signSession(SECRET, NOW)
    expect(t.startsWith('v1.')).toBe(true)
    expect(await verifySession(t, SECRET, NOW)).toBe(true)
  })
  it('expires after max age', async () => {
    const t = await signSession(SECRET, NOW)
    const later = new Date(NOW.getTime() + (SESSION_MAX_AGE_S + 1) * 1000)
    expect(await verifySession(t, SECRET, later)).toBe(false)
  })
  it('rejects a tampered char, other secret, undefined, v2 prefix', async () => {
    const t = await signSession(SECRET, NOW)
    const last = t.slice(-1) === 'A' ? 'B' : 'A'
    expect(await verifySession(t.slice(0, -1) + last, SECRET, NOW)).toBe(false)
    expect(await verifySession(t, 'b'.repeat(32), NOW)).toBe(false)
    expect(await verifySession(undefined, SECRET, NOW)).toBe(false)
    expect(await verifySession(t.replace(/^v1\./, 'v2.'), SECRET, NOW)).toBe(false)
    expect(await verifySession('garbage', SECRET, NOW)).toBe(false)
  })
  it('rejects a bumped expiry', async () => {
    const t = await signSession(SECRET, NOW)
    const [v, exp, mac] = t.split('.')
    expect(await verifySession([v, Number(exp) + 1, mac].join('.'), SECRET, NOW)).toBe(false)
  })
  it('rejects empty or short secret', async () => {
    const t = await signSession(SECRET, NOW)
    expect(await verifySession(t, '', NOW)).toBe(false)
  })
})

describe('isPublicPath', () => {
  it.each(['/login', '/login/setup', '/login/password', '/manifest.webmanifest', '/sw.js', '/apple-icon.png', '/icons/a.png', '/fonts/huninn-subset.woff2', '/_next/static/x.js', '/favicon.ico'])(
    '%s is public',
    (p) => expect(isPublicPath(p)).toBe(true),
  )
  it.each(['/hunt', '/hunt/l/3', '/settings', '/', '/loginx', '/api/x'])('%s is private', (p) =>
    expect(isPublicPath(p)).toBe(false),
  )
})
