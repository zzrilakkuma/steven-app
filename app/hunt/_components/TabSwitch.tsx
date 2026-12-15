import Link from 'next/link'
import type { HuntTab } from '@/lib/hunt/view'
import styles from '../hunt.module.css'

const TABS: { tab: HuntTab; label: string; href: string }[] = [
  { tab: 'today', label: '今天', href: '/hunt' },
  { tab: 'before', label: '之前', href: '/hunt?tab=before' },
  { tab: 'favorites', label: '收藏', href: '/hunt?tab=favorites' },
]

/** 今天／之前／收藏三段切換：換 query，沒有動畫（導覽不做動畫）。 */
export default function TabSwitch({ current }: { current: HuntTab }) {
  return (
    <nav className={styles.tabs} aria-label="找房分頁">
      {TABS.map((t) => (
        <Link
          key={t.tab}
          href={t.href}
          className={styles.tabLink}
          aria-current={t.tab === current ? 'page' : undefined}
          scroll={false}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
