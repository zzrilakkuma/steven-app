import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashPassword } from '@/lib/auth/password'
import { SESSION_COOKIE, verifySession } from '@/lib/auth/session'

// Server Action 的外圍（cookie、redirect）換成記錄用的假物件；密碼與 session 用真的。
const jar = new Map<string, string>()
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers({ host: 'localhost:3000' }),
}))
class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect ${to}`)
  }
}
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Redirect(to)
  },
}))
vi.mock('@/lib/server/db', () => ({ getDb: () => ({}) }))

const { passwordLogin } = await import('@/app/login/actions')

const SECRET = 's'.repeat(32)
const PASSWORD = 'correct horse'
let hash: string

beforeAll(async () => {
  hash = await hashPassword(PASSWORD)
})
beforeEach(() => {
  jar.clear()
  vi.stubEnv('SESSION_SECRET', SECRET)
  vi.stubEnv('APP_PASSWORD_HASH', hash)
})
afterEach(() => vi.unstubAllEnvs())

async function redirectOf(p: Promise<unknown>): Promise<string> {
  const e = await p.then(() => null, (err: unknown) => err)
  if (!(e instanceof Redirect)) throw new Error('expected a redirect')
  return e.to
}

describe('passwordLogin', () => {
  it('right password sets a valid session and goes to next', async () => {
    expect(await redirectOf(passwordLogin(PASSWORD, '/ledger'))).toBe('/ledger')
    expect(await verifySession(jar.get(SESSION_COOKIE), SECRET, new Date())).toBe(true)
  })

  it('an off-site next falls back to the default page', async () => {
    expect(await redirectOf(passwordLogin(PASSWORD, 'https://evil.example/x'))).toBe('/hunt')
  })

  it.each([['wrong'], [''], [42], [undefined], ['x'.repeat(2000)]])('rejects %j as password, no cookie', async (pw) => {
    expect(await passwordLogin(pw, '/hunt')).toEqual({ ok: false, reason: 'password' })
    expect(jar.has(SESSION_COOKIE)).toBe(false)
  })

  it('without APP_PASSWORD_HASH it is closed, even with the right password', async () => {
    vi.stubEnv('APP_PASSWORD_HASH', '')
    expect(await passwordLogin(PASSWORD, '/hunt')).toEqual({ ok: false, reason: 'closed' })
    expect(jar.has(SESSION_COOKIE)).toBe(false)
  })

  it('without a usable SESSION_SECRET it is closed', async () => {
    vi.stubEnv('SESSION_SECRET', 'short')
    expect(await passwordLogin(PASSWORD, '/hunt')).toEqual({ ok: false, reason: 'closed' })
    expect(jar.has(SESSION_COOKIE)).toBe(false)
  })
})
