import TabNav from '../../_ui/TabNav'
import type { HuntTab } from '@/lib/hunt/view'

const TABS: { key: HuntTab; label: string; href: string }[] = [
  { key: 'today', label: '今天', href: '/hunt' },
  { key: 'before', label: '之前', href: '/hunt?tab=before' },
  { key: 'favorites', label: '收藏', href: '/hunt?tab=favorites' },
]

/** 今天／之前／收藏三段切換：換 query，沒有動畫。 */
export default function TabSwitch({ current }: { current: HuntTab }) {
  return <TabNav label="找房分頁" items={TABS} current={current} />
}
