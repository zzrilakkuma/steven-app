import { describe, expect, it } from 'vitest'
import { makeKey, open, seal } from '@/lib/mail/secretBox'

describe('secretBox', () => {
  it('加密後解得回來，同一段字每次密文都不同', () => {
    const key = makeKey()
    const a = seal('refresh-token-假的', key)
    expect(a).not.toContain('refresh-token')
    expect(seal('refresh-token-假的', key)).not.toBe(a)
    expect(open(a, key)).toBe('refresh-token-假的')
  })

  it('金鑰不對、密文被改過、格式不對都解不開', () => {
    const key = makeKey()
    const sealed = seal('secret', key)
    expect(() => open(sealed, makeKey())).toThrow()
    const parts = sealed.split('.')
    parts[3] = Buffer.from('other!').toString('base64url')
    expect(() => open(parts.join('.'), key)).toThrow()
    expect(() => open('plain text', key)).toThrow(/v1/)
  })

  it('金鑰一定要 32 bytes', () => {
    expect(() => seal('x', undefined)).toThrow(/MAIL_TOKEN_KEY/)
    expect(() => seal('x', Buffer.from('short').toString('base64'))).toThrow(/MAIL_TOKEN_KEY/)
  })
})
