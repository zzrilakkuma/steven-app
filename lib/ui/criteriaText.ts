import { AREA_MIN, PRICE_MAX, STATION_RADIUS_M, SUITE_AREA_MIN, WALKUP_FLOOR_MAX } from '@/lib/criteria'

// 設定頁「找房條件」：數字從 lib/criteria.ts 組出來，其他照 PRODUCT_BRIEF.md › Search Criteria 的寫法。
const yuan = (n: number) => n.toLocaleString('en-US')

export const CRITERIA_ROWS: readonly [label: string, rule: string][] = [
  ['位置', `離松山、南港、汐科、汐止車站，或南港區、東湖、葫洲的捷運站 ${STATION_RADIUS_M} 公尺內`],
  ['類型與格局', '整層住家：1房1廳，或 2房以上；獨立套房也收'],
  ['坪數', `整層 ≥ ${AREA_MIN}坪；套房 ≥ ${SUITE_AREA_MIN}坪`],
  ['租金', `加管理費 ≤ ${yuan(PRICE_MAX)} 元/月`],
  ['樓層', `有電梯，或 ${WALKUP_FLOOR_MAX} 樓以下`],
  ['不收', '頂樓加蓋、分租、雅房、已租出、限性別、寫明沒有對外窗'],
  ['只標示', '可開伙、對外窗要問、仲介'],
]
