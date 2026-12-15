import Link from 'next/link'
import styles from './tabs.module.css'

export type TabItem<K extends string> = { key: K; label: string; href: string }

/** 頂端的分頁切換（找房的今天／之前／收藏、記帳的這個月／走勢／固定支出）：換網址，沒有動畫。 */
export default function TabNav<K extends string>({ label, items, current }: { label: string; items: TabItem<K>[]; current: K }) {
  return (
    <nav className={styles.tabs} aria-label={label}>
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={styles.tabLink} aria-current={t.key === current ? 'page' : undefined} scroll={false}>
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
