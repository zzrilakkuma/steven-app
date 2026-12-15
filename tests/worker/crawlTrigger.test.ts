import { describe, expect, it } from 'vitest'
import { dispatchCrawl } from '../../worker/crawl-trigger/index.js'

const env = { GITHUB_TOKEN: 't0ken', GITHUB_REPO: 'someone/some-repo' }

describe('dispatchCrawl', () => {
  it('asks GitHub to run crawl.yml on main', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const stub = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return new Response(null, { status: 204 })
    }) as unknown as typeof fetch
    await dispatchCrawl(env, stub)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.github.com/repos/someone/some-repo/actions/workflows/crawl.yml/dispatches')
    expect(calls[0].init.method).toBe('POST')
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ ref: 'main' })
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer t0ken')
  })
  it('fails loudly when GitHub refuses, without leaking the token', async () => {
    const run = dispatchCrawl(env, async () => new Response('Bad credentials', { status: 401 }))
    await expect(run).rejects.toThrow(/401/)
    await expect(run).rejects.not.toThrow(/t0ken/)
  })
  it('fails when the token is missing', async () => {
    await expect(dispatchCrawl({ GITHUB_REPO: 'a/b' }, async () => new Response(null, { status: 204 }))).rejects.toThrow(/GITHUB_TOKEN/)
  })
})
