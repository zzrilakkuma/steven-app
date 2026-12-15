import { taipeiHour } from '@/lib/time'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const TZ_OFFSET_MS = 8 * 3600_000 // 台灣無日光節約時間

function period(hour: number): string {
  if (hour >= 5 && hour < 11) return '早上'
  if (hour >= 11 && hour < 14) return '中午'
  if (hour >= 14 && hour < 18) return '下午'
  return '晚上'
}

/** 小報日期章：「12/11（五）早上」，台灣時間。 */
export function dateStamp(now: Date): string {
  const t = new Date(now.getTime() + TZ_OFFSET_MS)
  return `${t.getUTCMonth() + 1}/${t.getUTCDate()}（${WEEKDAYS[t.getUTCDay()]}）${period(taipeiHour(now))}`
}

/** 設定頁「上次抓 591」：「12/15（二）14:03」，台灣時間。 */
export function clockStamp(at: Date): string {
  const t = new Date(at.getTime() + TZ_OFFSET_MS)
  const hh = String(t.getUTCHours()).padStart(2, '0')
  const mm = String(t.getUTCMinutes()).padStart(2, '0')
  return `${t.getUTCMonth() + 1}/${t.getUTCDate()}（${WEEKDAYS[t.getUTCDay()]}）${hh}:${mm}`
}
