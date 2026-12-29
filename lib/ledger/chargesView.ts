import { formatAmount } from './format'
import { readMerchant, type Merchant } from './merchant'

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
export type CategoryRules = {
  /** readMerchant(...).key → 自己選的類別 */
  byMerchant: ReadonlyMap<string, string>
  /** 銀行用過的每一個類別，不分月份 */
  bankCategories: readonly string[]
}
export type ShopLine = {
  key: string
  name: string
  amount: number
  count: number
  /** '3 筆'；這一行全在同一個國外地區再加 '・在 US'，改過類別再加 '・你改過' */
  sub: string
  /** 這家店有改過類別 */
  changed: boolean
  /** 「改回去」那個選項的字。銀行把這家店這個月的都分在同一類時，括號裡寫是哪一類 */
  bankLabel: string
  /** 括號裡那一類；銀行分在好幾類時是 null */
  bankCategory: string | null
  /** 這家店這個月的新台幣筆數，不分類別；改一次會動到的就是這些 */
  moves: number
  /** 沒改過、而銀行把這家店這個月分在兩類以上時，改之前要先講的話 */
  spread: string | null
}
export type UnnamedLine = { amount: number; count: number; lines: { id: number; label: string; amount: string }[] }
export type ChargeCategory = { category: string; amount: number; share: number; count: number; shops: ShopLine[]; unnamed: UnnamedLine | null }

export type ChargesView = {
  month: string
  total: number
  count: number
  /** 最後一筆的日期（'12/27'），沒有就是 null */
  through: string | null
  /** 不是新台幣、沒算進合計的筆數 */
  foreign: number
  categories: ChargeCategory[]
  /** 換類別時可以選的：自己取的（照筆畫）、這個月的（照金額）、銀行其他的（照筆畫），不重複 */
  choices: string[]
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

const zhHant = (a: string, b: string) => a.localeCompare(b, 'zh-Hant')
const sumOf = (charges: Read[]) => charges.reduce((sum, c) => sum + c.amount, 0)
const bankCategory = (c: ChargeRow) => c.category ?? NO_CATEGORY

/** 一筆刷卡，加上認出來的店和實際算在哪一類（自己改過的蓋掉銀行分的） */
type Read = ChargeRow & { shop: Merchant | null; effective: string }

function read(c: ChargeRow, rules: CategoryRules): Read {
  const shop = readMerchant(c.merchant)
  return { ...c, shop, effective: (shop && rules.byMerchant.get(shop.key)) ?? bankCategory(c) }
}

// 不用 Map.groupBy：要 Node 21 以上，而專案沒有指定部署的 Node 版本
function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) {
    const group = groups.get(keyOf(item))
    if (group) group.push(item)
    else groups.set(keyOf(item), [item])
  }
  return groups
}

/** `mine`：這一類裡這家店的；`all`：這家店這個月的每一筆，不分類別。兩個都是新的在前。 */
function shopLine(shop: Merchant, mine: Read[], all: Read[], changed: boolean): ShopLine {
  const region = new Set(mine.map((c) => c.region)).size === 1 ? mine[0].region : null
  const bank = [...new Set(all.map(bankCategory))]
  const sub = [`${mine.length} 筆`, region && region !== HOME_REGION ? `在 ${region}` : null, changed ? '你改過' : null]
  return {
    key: shop.key,
    name: all[0].shop!.name,
    amount: sumOf(mine),
    count: mine.length,
    sub: sub.filter(Boolean).join('・'),
    changed,
    bankLabel: bank.length === 1 ? `照銀行分的（${bank[0]}）` : '照銀行分的',
    bankCategory: bank.length === 1 ? bank[0] : null,
    moves: all.length,
    spread: !changed && bank.length > 1 ? `這家店這個月分在 ${bank.length} 類，改了 ${all.length} 筆會一起換` : null,
  }
}

function unnamedLine(charges: Read[]): UnnamedLine | null {
  if (charges.length === 0) return null
  return {
    amount: sumOf(charges),
    count: charges.length,
    lines: charges.map((c) => ({ id: c.id, label: dayLabel(c.authorizedOn), amount: formatAmount(c.amount) })),
  }
}

/** 「花在哪」：每一類的合計，和裡面的錢給了哪些店 */
function byCategory(counted: Read[], rules: CategoryRules): ChargeCategory[] {
  const total = sumOf(counted)
  const byShop = groupBy(counted, (c) => c.shop?.key)
  return [...groupBy(counted, (c) => c.effective)]
    .map(([category, charges]) => {
      const amount = sumOf(charges)
      const shops: ShopLine[] = []
      for (const [key, mine] of groupBy(charges, (c) => c.shop?.key)) {
        if (key !== undefined) shops.push(shopLine(mine[0].shop!, mine, byShop.get(key)!, rules.byMerchant.has(key)))
      }
      shops.sort((a, b) => b.amount - a.amount || zhHant(a.name, b.name))
      const unnamed = unnamedLine(charges.filter((c) => !c.shop))
      return { category, amount, share: total === 0 ? 0 : amount / total, count: charges.length, shops, unnamed }
    })
    .sort((a, b) => b.amount - a.amount || zhHant(a.category, b.category))
}

function choicesFor(categories: ChargeCategory[], rules: CategoryRules): string[] {
  const bank = new Set(rules.bankCategories)
  const own = [...rules.byMerchant.values()].filter((c) => !bank.has(c)).sort(zhHant)
  return [...new Set([...own, ...categories.map((c) => c.category), ...[...bank].sort(zhHant)])]
}

/** 改完之後類別不換位置：原來的照 `prev`（空掉的也留著），新冒出來的照 `next` 接在後面 */
export function keepOrder(prev: readonly string[], next: readonly string[]): string[] {
  return [...new Set([...prev, ...next])]
}

function line(c: Read, showCard: boolean): ChargeLine {
  const category = c.effective
  // 沒有店名（不是國泰特約商店）就用類別當名稱，不重複寫
  const sub = [c.authorizedTime, c.merchant ? category : null, c.region && c.region !== HOME_REGION ? `在 ${c.region}` : null, showCard ? `卡 ${c.cardLast4}` : null]
  return {
    id: c.id,
    title: c.merchant ?? category,
    sub: sub.filter(Boolean).join('・'),
    amount: c.currency === 'TWD' ? formatAmount(c.amount) : `${c.currency} ${formatAmount(c.amount)}`,
  }
}

export function buildChargesView(rows: ChargeRow[], month: string, currentMonth: string, mail: MailState, rules: CategoryRules): ChargesView {
  const sorted = rows
    .map((c) => read(c, rules))
    .sort((a, b) => b.authorizedOn.localeCompare(a.authorizedOn) || b.authorizedTime.localeCompare(a.authorizedTime) || b.id - a.id)
  const counted = sorted.filter((c) => c.currency === 'TWD')
  const total = sumOf(counted)
  const showCard = new Set(sorted.map((c) => c.cardLast4)).size > 1

  const categories = byCategory(counted, rules)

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
    choices: choicesFor(categories, rules),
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
