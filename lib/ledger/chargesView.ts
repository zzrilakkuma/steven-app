import { formatAmount } from './format'

// 「消費」畫面：一個月的刷卡，從銀行通知信讀來的（lib/mail）。純函式，畫面上的字都在這裡決定。
// 金額是授權金額，不是帳單金額；合計只加新台幣的。

export type ChargeRow = {
  id: number
  /** 'YYYY-MM-DD' */
  authorizedOn: string
  /** 'HH:MM' */
  authorizedTime: string
  currency: string
  amount: number
  merchant: string | null
  category: string | null
  region: string | null
  cardLast4: string
}

export type MailState = {
  connected: boolean
  lastStatus: 'ok' | 'auth' | 'error' | null
  /** 這個月有幾封通知信裡有讀不懂的消費 */
  unreadable: number
}

export type ChargeLine = { id: number; title: string; sub: string; amount: string }
export type ChargeDay = { date: string; label: string; subtotal: number; lines: ChargeLine[] }
export type ChargeCategory = { category: string; amount: number; share: number; count: number }

export type ChargesView = {
  month: string
  total: number
  count: number
  /** 最後一筆的日期（'12/27'），沒有就是 null */
  through: string | null
  /** 不是新台幣、沒算進合計的筆數 */
  foreign: number
  categories: ChargeCategory[]
  days: ChargeDay[]
  /** 沒有任何一筆時要說的那句話 */
  empty: string | null
  /** 讀信出了狀況時的說明，安靜的灰字 */
  notices: string[]
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const NO_CATEGORY = '其他'
const HOME_REGION = 'TW'

/** '2026-12-07' → '12/7（一）' */
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WEEKDAYS[d.getUTCDay()]}）`
}

const shortDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`

function line(c: ChargeRow, showCard: boolean): ChargeLine {
  const category = c.category ?? NO_CATEGORY
  // 沒有店名（不是國泰特約商店）就用類別當名稱，不重複寫
  const sub = [c.authorizedTime, c.merchant ? category : null, c.region && c.region !== HOME_REGION ? `在 ${c.region}` : null, showCard ? `卡 ${c.cardLast4}` : null]
  return {
    id: c.id,
    title: c.merchant ?? category,
    sub: sub.filter(Boolean).join('・'),
    amount: c.currency === 'TWD' ? formatAmount(c.amount) : `${c.currency} ${formatAmount(c.amount)}`,
  }
}

export function buildChargesView(rows: ChargeRow[], month: string, currentMonth: string, mail: MailState): ChargesView {
  const sorted = [...rows].sort((a, b) => b.authorizedOn.localeCompare(a.authorizedOn) || b.authorizedTime.localeCompare(a.authorizedTime) || b.id - a.id)
  const counted = sorted.filter((c) => c.currency === 'TWD')
  const total = counted.reduce((sum, c) => sum + c.amount, 0)
  const showCard = new Set(sorted.map((c) => c.cardLast4)).size > 1

  const byCategory = new Map<string, { amount: number; count: number }>()
  for (const c of counted) {
    const key = c.category ?? NO_CATEGORY
    const cur = byCategory.get(key) ?? { amount: 0, count: 0 }
    byCategory.set(key, { amount: cur.amount + c.amount, count: cur.count + 1 })
  }
  const categories = [...byCategory]
    .map(([category, v]) => ({ category, ...v, share: total === 0 ? 0 : v.amount / total }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category, 'zh-Hant'))

  const days: ChargeDay[] = []
  for (const c of sorted) {
    let day = days.at(-1)
    if (!day || day.date !== c.authorizedOn) {
      day = { date: c.authorizedOn, label: dayLabel(c.authorizedOn), subtotal: 0, lines: [] }
      days.push(day)
    }
    if (c.currency === 'TWD') day.subtotal += c.amount
    day.lines.push(line(c, showCard))
  }

  const notices: string[] = []
  if (mail.lastStatus === 'auth') notices.push('信箱的授權過期了，重新連一次之後才會有新的')
  else if (mail.lastStatus === 'error') notices.push('上次讀信箱失敗，下個整點會再試')
  if (mail.unreadable > 0) notices.push(`有 ${mail.unreadable} 封通知信裡有讀不懂的消費，沒算進來`)

  let empty: string | null = null
  if (sorted.length === 0) {
    if (!mail.connected) empty = '還沒連上信箱，連上之後刷卡會自己出現在這裡'
    else empty = month === currentMonth ? '這個月還沒有刷卡通知' : '這個月沒有刷卡紀錄'
  }

  return {
    month,
    total,
    count: sorted.length,
    through: sorted.length ? shortDay(sorted[0].authorizedOn) : null,
    foreign: sorted.length - counted.length,
    categories,
    days,
    empty,
    notices,
  }
}

/** 上個月、下個月（'YYYY-MM-01'）。 */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10)
}
