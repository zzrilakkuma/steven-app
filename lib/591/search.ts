import { PRICE_MAX, TAIPEI_SECTIONS, XIZHI_SECTION } from '@/lib/criteria'
import { visibleText } from './detailPage'

/** kind 是 591 的類型代碼：1 整層住家、2 獨立套房。兩種要分開搜。 */
export const SEARCH_GROUPS: { name: '台北' | '汐止' | '台北套房' | '汐止套房'; region: number; sections: number[]; kind: 1 | 2 }[] = [
  { name: '台北', region: 1, sections: TAIPEI_SECTIONS, kind: 1 },
  { name: '汐止', region: 3, sections: [XIZHI_SECTION], kind: 1 },
  { name: '台北套房', region: 1, sections: TAIPEI_SECTIONS, kind: 2 },
  { name: '汐止套房', region: 3, sections: [XIZHI_SECTION], kind: 2 },
]

export const SECTION_NAMES: Record<number, string> = { 4: '松山區', 7: '信義區', 10: '內湖區', 11: '南港區', 27: '汐止區' }

export const PAGE_SIZE = 30

export function listUrl(group: (typeof SEARCH_GROUPS)[number], page: number): string {
  // 逗號不編碼：591 前端自己產生的網址就是 section=4,7,10,11
  const params = [
    `region=${group.region}`,
    `section=${group.sections.join(',')}`,
    `kind=${group.kind}`,
    // 格局只有整層住家有；套房沒有格局，「可開伙」591 沒有可靠的篩選參數，抓回來再看標籤
    ...(group.kind === 1 ? ['layout=1,2,3,4'] : []),
    `price=0_${PRICE_MAX}`,
    'acreage=10_',
    'sort=posttime_desc',
    `page=${page}`,
  ]
  return `https://rent.591.com.tw/list?${params.join('&')}`
}

export type Fetcher = (url: string) => Promise<{ status: number; body: string }>

export class BlockedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BlockedError'
  }
}

export class FetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FetchError'
  }
}

const MIN_GAP_MS = 2000
const MAX_GAP_MS = 4000

/**
 * 每次請求前（第一次除外）隨機等 2–4 秒。403/429/驗證頁 → BlockedError（本輪要整個停下）。
 * 404 照常回傳內容，讓詳細頁的下架判斷有機會看到；其他非 2xx → FetchError。
 */
export function politeFetcher(
  inner: Fetcher,
  sleep: (ms: number) => Promise<void>,
  rand: () => number,
): (url: string) => Promise<string> {
  let first = true
  return async (url) => {
    if (!first) await sleep(Math.round(MIN_GAP_MS + rand() * (MAX_GAP_MS - MIN_GAP_MS)))
    first = false
    const { status, body } = await inner(url)
    if (status === 403 || status === 429) throw new BlockedError(`591 回應 ${status}：${url}`)
    // 只看可見文字：下架頁的 script/footer 裡出現「驗證」不算被擋
    if (!body.includes('__NUXT__') && visibleText(body).includes('驗證')) throw new BlockedError(`591 回驗證頁：${url}`)
    if (status !== 404 && (status < 200 || status >= 300)) throw new FetchError(`591 回應 ${status}：${url}`)
    return body
  }
}
