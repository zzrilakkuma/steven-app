import { isQuiet, taipeiHour } from '@/lib/time'

export type NotifyEvent =
  | { kind: 'new'; listingId: number; summary: string }
  | { kind: 'rematch'; listingId: number; summary: string }
  | { kind: 'delisted'; listingId: number; summary: string }

export type PushMessage = {
  title: string
  body: string
  url: string
  listingIds: number[]
  /** 每個 listing 原本的事件種類；送成功後依種類 markNotified。 */
  items: { listingId: number; kind: NotifyEvent['kind'] }[]
}

const toItems = (events: NotifyEvent[]) => events.map((e) => ({ listingId: e.listingId, kind: e.kind }))

const TITLES = { new: '新物件', rematch: '降價後符合', delisted: '收藏的物件下架了' } as const
const MERGE_OVER = 3

function single(e: NotifyEvent): PushMessage {
  return { title: TITLES[e.kind], body: e.summary, url: `/hunt?focus=${e.listingId}`, listingIds: [e.listingId], items: toItems([e]) }
}

function digest(title: string, events: NotifyEvent[]): PushMessage {
  return { title, body: events.map((e) => e.summary).join('\n'), url: '/hunt', listingIds: events.map((e) => e.listingId), items: toItems(events) }
}

/** new+rematch 為「新的」群組；delisted 永遠個別送。 */
function plan(events: NotifyEvent[], mergeAbove: number, mergeTitle: (n: number) => string): PushMessage[] {
  const fresh = events.filter((e) => e.kind !== 'delisted')
  const delisted = events.filter((e) => e.kind === 'delisted')
  const out = fresh.length > mergeAbove ? [digest(mergeTitle(fresh.length), fresh)] : fresh.map(single)
  return [...out, ...delisted.map(single)]
}

export function planPushes(
  now: Date,
  fresh: NotifyEvent[],
  held: NotifyEvent[],
  quiet: { start: number; end: number },
): { send: PushMessage[]; hold: NotifyEvent[] } {
  if (isQuiet(now, quiet.start, quiet.end)) return { send: [], hold: [...held, ...fresh] }
  // 扣住的事件一律送出（N>1 合併成一則，N=1 當一般推播）
  // 只有在靜音結束那個鐘點送出才是「昨晚」；補送（送失敗或漏跑）就說「之前」
  const heldWord = taipeiHour(now) === quiet.end ? '昨晚' : '之前'
  const send = [
    ...plan(held, 1, (n) => `${heldWord}有 ${n} 間新的`),
    ...plan(fresh, MERGE_OVER, (n) => `這小時有 ${n} 間新的`),
  ]
  return { send, hold: [] }
}

export function listingSummary(i: { sectionName: string; price: number; areaPing: number; floorText: string }): string {
  return `${i.sectionName} ${i.price.toLocaleString('en-US')} 元/月・${i.areaPing}坪，${i.floorText}`
}
