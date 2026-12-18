import type { HuntSort } from './board'
import type { HuntTab } from './view'

/** 找房小報的網址：預設值（今天、最新）不寫進 query。 */
export function huntHref(o: { tab: HuntTab; sort: HuntSort; focus?: number }): string {
  const q = new URLSearchParams()
  if (o.tab !== 'today') q.set('tab', o.tab)
  if (o.sort !== 'newest') q.set('sort', o.sort)
  if (o.focus !== undefined) q.set('focus', String(o.focus))
  const s = q.toString()
  return s ? `/hunt?${s}` : '/hunt'
}
