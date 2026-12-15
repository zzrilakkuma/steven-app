import { describe, expect, it } from 'vitest'
import { relyingParty } from '@/lib/auth/passkey'

describe('relyingParty', () => {
  it.each([
    ['localhost', 'localhost', 'http://localhost'],
    ['localhost:3000', 'localhost', 'http://localhost:3000'],
    ['LOCALHOST:3100', 'localhost', 'http://localhost:3100'],
    ['steven-app.vercel.app', 'steven-app.vercel.app', 'https://steven-app.vercel.app'],
    ['Steven-App.Vercel.app', 'steven-app.vercel.app', 'https://steven-app.vercel.app'],
    ['app.example.com:8443', 'app.example.com', 'https://app.example.com:8443'],
  ])('%s -> rpID %s, origin %s', (host, id, origin) => {
    expect(relyingParty(host)).toMatchObject({ id, origin })
  })

  it.each([null, '', ' ', 'a b', 'evil.com/path', 'evil.com@x.com', 'x.com:', 'x.com:port', '192.168.0.2:3000', '-bad.com', 'a..b', 'https://x.com'])(
    '%j -> null',
    (host) => {
      expect(relyingParty(host)).toBeNull()
    },
  )
})
