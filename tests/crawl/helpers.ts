import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { listUrl, politeFetcher, SEARCH_GROUPS, type Fetcher } from '@/lib/591/search'
import { STATIONS } from '@/lib/criteria'

const XIKE_STATION = STATIONS.find((s) => s.name === '汐科站')!

export const fixture = (name: string) => readFileSync(join(__dirname, '../fixtures/591', `${name}.html`), 'utf8')

type Response = string | { status: number; body: string }
type GroupName = (typeof SEARCH_GROUPS)[number]['name']

/** 合成列表頁：只有 parseListPage 會看的那段 `window.__NUXT__={data:{"rent-list":{total,dataList}}}`。 */
export function listHtml(total: number, rows: object[]): string {
  const payload = { data: { 'rent-list': { total, dataList: rows } } }
  return `<html><body><script>window.__NUXT__=${JSON.stringify(payload)}</script></body></html>`
}

/** 591 原始列表列；預設值通過 listStage（汐止、有租補標記、1房1廳、12 坪、16,000）。 */
export function row(
  id: string,
  o: Partial<{ price: string; section: number; tags: string[]; floor: string; area: number; layout: string; address: string }> = {},
) {
  const section = o.section ?? 27
  return {
    id,
    title: `測試物件 ${id}`,
    url: `https://rent.591.com.tw/${id}`,
    price: o.price ?? '16,000',
    floor_name: o.floor ?? '3F/7F',
    area: o.area ?? 12,
    layoutStr: o.layout ?? '1房1廳',
    kind: 1,
    address: o.address ?? `汐止區-測試路${id}巷`,
    regionid: section === 27 ? 3 : 1,
    sectionid: section,
    role_name: '屋主',
    tags: o.tags ?? ['租金補貼'],
    photoList: [],
    surrounding: {},
  }
}

/**
 * 合成詳細頁：parseDetailPage 只需要 `data.<任意 key>.data.positionRound`（座標）、
 * `title`（性別字樣）與 `service.facility`（lift active=1 → 有電梯）。
 */
export function detailHtml(d: { lat: number; lng: number; title?: string; lift?: boolean }): string {
  const detail = {
    title: d.title ?? '測試物件',
    positionRound: { lat: d.lat, lng: d.lng, data: [] },
    service: { facility: d.lift ? [{ key: 'lift', active: 1 }] : [], descData: [] },
  }
  return `<html><body><script>window.__NUXT__=${JSON.stringify({ data: { detail: { data: detail } } })}</script></body></html>`
}

/** 沒指定詳細頁的物件：汐科站東邊 0–750m，依編號末三碼錯開（不同編號不會落在同一點）。 */
export function defaultCoords(id: string) {
  return { lat: XIKE_STATION.lat, lng: XIKE_STATION.lng + ((Number(id) % 1000) / 1000) * 0.0074 }
}

/** 真實 fixture 的列表：台北 10 筆（全部沒有租補標記）、汐止 7 筆（列表階段全過）。 */
export const REAL_LISTS: Partial<Record<GroupName, Response[]>> = {
  台北: [fixture('list-taipei-p1')],
  汐止: [fixture('list-xizhi-p1')],
}
/** 真實 detail-xizhi 對應 22500058，離汐科站約 2.8km。 */
export const REAL_DETAILS: Record<string, Response> = { '22500058': fixture('detail-xizhi') }

/**
 * 假 591：列表網址 → lists[組][page-1]（沒給的頁回空列表）；詳細頁 → details[id]
 * （沒給的回 defaultCoords 的合成詳細頁）。外面包真的 politeFetcher（sleep 不等）。
 */
export function fake591(opts: { lists?: Partial<Record<GroupName, Response[]>>; details?: Record<string, Response> } = {}) {
  const calls: string[] = []
  const inner: Fetcher = async (url) => {
    calls.push(url)
    const toRes = (r: Response) => (typeof r === 'string' ? { status: 200, body: r } : r)
    for (const g of SEARCH_GROUPS) {
      for (let page = 1; page <= 20; page++) {
        if (url !== listUrl(g, page)) continue
        const r = opts.lists?.[g.name]?.[page - 1]
        return toRes(r ?? listHtml(0, []))
      }
    }
    const m = /^https:\/\/rent\.591\.com\.tw\/(\d+)$/.exec(url)
    if (m) return toRes(opts.details?.[m[1]] ?? detailHtml(defaultCoords(m[1])))
    throw new Error(`unexpected url ${url}`)
  }
  const fetchHtml = politeFetcher(inner, async () => {}, () => 0)
  return { fetchHtml, calls, detailCalls: () => calls.filter((u) => !u.includes('/list?')) }
}

// 台灣時間 = UTC+8
export const TPE_10 = new Date('2026-12-11T02:00:00Z')
export const TPE_02 = new Date('2026-12-10T18:00:00Z')
export const TPE_08 = new Date('2026-12-11T00:00:00Z')
