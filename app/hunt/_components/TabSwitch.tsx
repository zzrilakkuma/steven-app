import TabNav from '../../_ui/TabNav'
import type { HuntSort } from '@/lib/hunt/board'
import { huntHref } from '@/lib/hunt/href'
import type { HuntTab } from '@/lib/hunt/view'

const TABS: { key: HuntTab; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'favorites', label: '收藏' },
]

/** 全部／收藏兩段切換：換 query，沒有動畫。換分頁時排序跟著走。 */
export default function TabSwitch({ current, sort }: { current: HuntTab; sort: HuntSort }) {
  return <TabNav label="找房分頁" items={TABS.map((t) => ({ ...t, href: huntHref({ tab: t.key, sort }) }))} current={current} />
}
