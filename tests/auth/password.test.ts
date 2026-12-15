import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '@/lib/auth/password'

describe('password', () => {
  it('hash then verify right and wrong', async () => {
    const h = await hashPassword('correct horse')
    expect(h.startsWith('scrypt$')).toBe(true)
    expect(await verifyPassword('correct horse', h)).toBe(true)
    expect(await verifyPassword('wrong', h)).toBe(false)
  })
  it('salts differ', async () => {
    expect(await hashPassword('x')).not.toBe(await hashPassword('x'))
  })
  it('malformed stored returns false without throwing', async () => {
    for (const s of ['', 'nope', 'scrypt$', 'scrypt$a$', 'bcrypt$a$b', 'scrypt$!!$@@', 'scrypt$AAAA$AA']) {
      expect(await verifyPassword('x', s)).toBe(false)
    }
  })
})
