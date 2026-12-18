import { taipeiMonth } from '@/lib/time'
import { AMOUNT_MAX } from './limits'

const MINUS = '−' // 設計規格寫「−589,008」，用真正的減號，不用連字號

/** 千分位，不加幣別；負數用減號。 */
export function formatAmount(n: number): string {
  const body = Math.abs(n).toLocaleString('en-US')
  return n < 0 ? `${MINUS}${body}` : body
}

/** 跟上次的差額：+12,340、−8,000；沒變就寫 0。 */
export function formatDelta(n: number): string {
  if (n === 0) return '0'
  return n > 0 ? `+${formatAmount(n)}` : formatAmount(n)
}

/** '2026-12-01' → '2026/12' */
export function monthLabel(month: string): string {
  return month.slice(0, 7).replace('-', '/')
}

/** '2026-01-05' → '1/5'（月/日，不補零） */
export function closedOnLabel(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`
}

/** 網址 ?month=YYYY-MM → '2026-12-01'。格式不對、不存在的月份、比當月還晚，都當成當月。 */
export function parseMonthParam(raw: string | undefined, now: Date): string {
  const current = taipeiMonth(now)
  if (!raw || !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw)) return current
  const month = `${raw}-01`
  return month > current ? current : month
}

/** Server Action 收到的月份：只收 'YYYY-MM-01'，而且不晚於台灣的當月。 */
export function isWritableMonth(value: unknown, now: Date): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(value) && value <= taipeiMonth(now)
}

/** 輸入框的字 → 金額。可以有千分位逗號和空白；只收 0 以上的整數，其他回 null。 */
export function parseAmount(text: string): number | null {
  const digits = text.replace(/[,\s]/g, '')
  if (!/^\d{1,10}$/.test(digits)) return null
  const n = Number(digits)
  return n <= AMOUNT_MAX ? n : null
}
