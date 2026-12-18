const TZ_OFFSET_MS = 8 * 3600_000 // 台灣無日光節約時間
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hourCycle: 'h23' })

export function taipeiHour(now: Date): number {
  return Number(fmt.format(now)) % 24
}

/** 最近一個台灣 08:00（now 在 08:00 前 → 前一天 08:00）。 */
export function huntDayStart(now: Date): Date {
  const shifted = new Date(now.getTime() + TZ_OFFSET_MS)
  let dayStart = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 8)
  if (shifted.getTime() < dayStart) dayStart -= 24 * 3600_000
  return new Date(dayStart - TZ_OFFSET_MS)
}

export function isQuiet(now: Date, quietStart = 23, quietEnd = 8): boolean {
  const h = taipeiHour(now)
  return quietStart > quietEnd ? h >= quietStart || h < quietEnd : h >= quietStart && h < quietEnd
}

/** 台灣時間的當月，寫成每月 1 日（'2026-12-01'），跟資料庫的 month 欄同形。 */
export function taipeiMonth(now: Date): string {
  const t = new Date(now.getTime() + TZ_OFFSET_MS)
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-01`
}

/** 台灣時間的日期（'2026-12-18'）。 */
export function taipeiDate(d: Date): string {
  const t = new Date(d.getTime() + TZ_OFFSET_MS)
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}
