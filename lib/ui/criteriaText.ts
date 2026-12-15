import { AREA_MIN, PRICE_MAX, XIZHI_RADIUS_M } from '@/lib/criteria'

// 設定頁「找房條件」：數字從 lib/criteria.ts 組出來，其他照 PRODUCT_BRIEF.md › Search Criteria 的寫法。
const yuan = (n: number) => n.toLocaleString('en-US')
const km = (m: number) => `${m / 1000} 公里`

export const CRITERIA_ROWS: readonly [label: string, rule: string][] = [
  ['類型與格局', '整層住家；1房1廳，或 2房以上；1房0廳、套房、雅房、分租不收'],
  ['租補', '必須有 591「租金補貼」標記'],
  ['租金', `租金本身 ≤ ${yuan(PRICE_MAX)} 元/月`],
  ['坪數', `≥ ${AREA_MIN}坪`],
  ['地區', `台北市南港、松山、信義；新北汐止只收汐科站 ${km(XIZHI_RADIUS_M)}內`],
  ['頂樓加蓋', '確定有電梯才推；電梯不明也不推'],
  ['租客限制', '限女（限制性別）不推；寵物、入籍不篩'],
  ['仲介', '推，標「仲介・可能有服務費」'],
]
