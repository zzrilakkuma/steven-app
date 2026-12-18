import Link from 'next/link'
import type { HuntSort } from '@/lib/hunt/board'
import type { HuntTab } from '@/lib/hunt/view'
import { huntHref } from '@/lib/hunt/href'
import styles from '../hunt.module.css'

const SORTS: { key: HuntSort; label: string }[] = [
  { key: 'newest', label: '最新' },
  { key: 'price', label: '租金低' },
  { key: 'area', label: '坪數大' },
  { key: 'near', label: '離車站近' },
]

/** 清單上方的排序：換 query，沒有動畫（跟分頁切換一樣）。 */
export default function SortBar({ tab, current }: { tab: HuntTab; current: HuntSort }) {
  return (
    <nav className={styles.sortBar} aria-label="排序">
      {SORTS.map((s) => (
        <Link
          key={s.key}
          href={huntHref({ tab, sort: s.key })}
          className={`${styles.sortChip} ${styles.press}`}
          aria-current={s.key === current ? 'true' : undefined}
          scroll={false}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  )
}
