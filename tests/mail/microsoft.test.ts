import { describe, expect, it } from 'vitest'
import { authorizeUrl, listMailSince, MailAuthError, mailHtml, type Http } from '@/lib/mail/microsoft'

describe('authorizeUrl', () => {
  it('只要唯讀的 Mail.Read，走個人帳號的端點，帶 PKCE', () => {
    const u = new URL(authorizeUrl({ clientId: 'abc', redirectUri: 'http://localhost:5555', challenge: 'ch', state: 'st' }))
    expect(u.origin + u.pathname).toBe('https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize')
    expect(u.searchParams.get('scope')).toBe('offline_access https://graph.microsoft.com/Mail.Read')
    expect(u.searchParams.get('code_challenge_method')).toBe('S256')
    expect(u.searchParams.get('redirect_uri')).toBe('http://localhost:5555')
  })
})

describe('Graph', () => {
  it('下一頁的網址不是 Graph 的就不帶 token 去', async () => {
    const seen: string[] = []
    const http: Http = async (url) => {
      seen.push(url)
      return { status: 200, json: async () => ({ value: [], '@odata.nextLink': 'https://evil.example/steal' }) }
    }
    const all = async () => {
      for await (const m of listMailSince(http, 't', new Date('2026-12-01T00:00:00Z'))) void m
    }
    await expect(all()).rejects.toThrow('不是 Graph 的網址')
    expect(seen).toHaveLength(1)
    expect(new URL(seen[0]).searchParams.get('$filter')).toBe('receivedDateTime ge 2026-12-01T00:00:00Z')
  })

  it('401 是授權問題，其他是一般錯誤', async () => {
    const status = (s: number): Http => async () => ({ status: s, json: async () => ({ error: { code: 'X' } }) })
    await expect(mailHtml(status(401), 't', 'id')).rejects.toBeInstanceOf(MailAuthError)
    await expect(mailHtml(status(500), 't', 'id')).rejects.not.toBeInstanceOf(MailAuthError)
  })
})
