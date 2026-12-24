import TabNav from '../../_ui/TabNav'
import type { HuntSort } from '@/lib/hunt/board'
import { huntHref } from '@/lib/hunt/href'
import type { HuntScreen } from '@/lib/hunt/view'

const TABS: { key: HuntScreen; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'favorites', label: '收藏' },
  { key: 'map', label: '地圖' },
]

/** 全部／收藏／地圖三段切換：換 query，沒有動畫。換分頁時排序跟著走。 */
export default function TabSwitch({ current, sort }: { current: HuntScreen; sort: HuntSort }) {
  return <TabNav label="找房分頁" items={TABS.map((t) => ({ ...t, href: huntHref({ tab: t.key, sort }) }))} current={current} />
}
