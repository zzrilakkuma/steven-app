import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BlockedError, listUrl, politeFetcher, SEARCH_GROUPS, SECTION_NAMES, type Fetcher } from '@/lib/591/search'

const fixture = (name: string) => readFileSync(join(__dirname, '../fixtures/591', `${name}.html`), 'utf8')
const taipei = SEARCH_GROUPS.find((g) => g.name === '台北')!
const xizhi = SEARCH_GROUPS.find((g) => g.name === '汐止')!

describe('listUrl', () => {
  it('台北第 2 頁帶齊所有篩選參數', () => {
    const url = listUrl(taipei, 2)
    expect(url.startsWith('https://rent.591.com.tw/list?')).toBe(true)
    for (const part of [
      'region=1', 'section=4,7,10,11', 'kind=1', 'layout=1,2,3,4', 'price=0_22000',
      'acreage=10_', 'sort=posttime_desc', 'page=2',
    ]) expect(url).toContain(part)
    expect(url).not.toContain('rental-subsidy')
  })

  it('每個地區各搜一次整層住家和獨立套房，套房不帶格局', () => {
    expect(SEARCH_GROUPS.map((g) => `${g.region}/${g.kind}`).sort()).toEqual(['1/1', '1/2', '3/1', '3/2'])
    const suites = listUrl(SEARCH_GROUPS.find((g) => g.name === '台北套房')!, 1)
    expect(suites).toContain('kind=2')
    expect(suites).not.toContain('layout=')
    expect(suites).toContain('price=0_22000')
    expect(suites).toContain('acreage=10_')
  })

  it('汐止是 region 3、section 27', () => {
    const url = listUrl(xizhi, 1)
    expect(url).toContain('region=3')
    expect(url).toContain('section=27')
    expect(url).toContain('page=1')
  })

  it('SECTION_NAMES 涵蓋所有搜尋區', () => {
    for (const g of SEARCH_GROUPS) for (const s of g.sections) expect(SECTION_NAMES[s]).toBeTruthy()
    expect(SECTION_NAMES[4]).toBe('松山區')
  })
})

describe('politeFetcher', () => {
  const ok: Fetcher = async () => ({ status: 200, body: '<script>window.__NUXT__={}</script>' })

  it('第一次不等，之後每次先 sleep 2000–4000ms', async () => {
    const sleeps: number[] = []
    const rands = [0, 0.5, 0.999]
    let i = 0
    const fetch = politeFetcher(ok, async (ms) => { sleeps.push(ms) }, () => rands[i++])
    await fetch('a')
    expect(sleeps).toEqual([])
    await fetch('b')
    await fetch('c')
    await fetch('d')
    expect(sleeps).toHaveLength(3)
    expect(sleeps[0]).toBe(2000)
    expect(sleeps[1]).toBe(3000)
    for (const ms of sleeps) {
      expect(ms).toBeGreaterThanOrEqual(2000)
      expect(ms).toBeLessThanOrEqual(4000)
    }
  })

  it('sleep 在呼叫 inner 之前', async () => {
    const log: string[] = []
    const fetch = politeFetcher(
      async (url) => { log.push(`fetch ${url}`); return { status: 200, body: '__NUXT__' } },
      async () => { log.push('sleep') },
      () => 0,
    )
    await fetch('a')
    await fetch('b')
    expect(log).toEqual(['fetch a', 'sleep', 'fetch b'])
  })

  it.each([403, 429])('%i → BlockedError', async (status) => {
    const fetch = politeFetcher(async () => ({ status, body: '' }), async () => {}, () => 0)
    await expect(fetch('a')).rejects.toBeInstanceOf(BlockedError)
  })

  it('不含 __NUXT__ 且含「驗證」→ BlockedError', async () => {
    const fetch = politeFetcher(async () => ({ status: 200, body: fixture('blocked') }), async () => {}, () => 0)
    await expect(fetch('a')).rejects.toBeInstanceOf(BlockedError)
  })

  it('下架頁只有 script 裡含「驗證」→ 不算被擋', async () => {
    const body =
      '<html><head><title>物件不存在</title><script>var msg="請完成驗證"</script><style>.驗證{}</style></head>' +
      '<body><h1>物件已下架</h1><!-- 驗證 --></body></html>'
    const fetch = politeFetcher(async () => ({ status: 404, body }), async () => {}, () => 0)
    await expect(fetch('a')).resolves.toBe(body)
  })

  it('有 __NUXT__ 的正常頁即使文字含「驗證」也照常回傳', async () => {
    const body = '<p>手機驗證</p><script>window.__NUXT__={}</script>'
    const fetch = politeFetcher(async () => ({ status: 200, body }), async () => {}, () => 0)
    await expect(fetch('a')).resolves.toBe(body)
  })

  it('404 回傳內容（讓下架頁可以被判斷）；5xx 丟一般錯誤', async () => {
    const gone = fixture('detail-gone')
    const f404 = politeFetcher(async () => ({ status: 404, body: gone }), async () => {}, () => 0)
    await expect(f404('a')).resolves.toBe(gone)
    const f500 = politeFetcher(async () => ({ status: 500, body: '' }), async () => {}, () => 0)
    const err = await f500('a').catch((e) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(BlockedError)
  })
})
