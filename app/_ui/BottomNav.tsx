import Link from 'next/link'
import controls from './controls.module.css'
import styles from './bottomNav.module.css'

export type NavItem = 'hunt' | 'ledger'

const ITEMS: { key: NavItem; label: string; href: string; icon: React.ReactNode }[] = [
  {
    key: 'hunt',
    label: '找房',
    href: '/hunt',
    icon: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z" />,
  },
  {
    key: 'ledger',
    label: '記帳',
    href: '/ledger',
    icon: <path d="M7 4.5h10a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM9.5 9h5M9.5 12.5h5" />,
  },
]

/**
 * 底部導覽：只放在兩個功能的頂層畫面（找房小報、記帳）。固定在螢幕底，避開 home bar；
 * 前面墊一塊同高的空白，頁面最後一列才不會被蓋住。導覽換頁沒有動畫。
 */
export default function BottomNav({ current }: { current: NavItem }) {
  return (
    <>
      <div className={styles.spacer} aria-hidden="true" />
      <nav className={styles.nav} data-bottom-nav aria-label="主要導覽">
        <div className={styles.items}>
          {ITEMS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              prefetch={false}
              className={`${styles.item} ${controls.press}`}
              aria-current={item.key === current ? 'page' : undefined}
            >
              <span className={styles.indicator}>
                <svg className={controls.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  {item.icon}
                </svg>
              </span>
              <span className={styles.label}>{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  )
}
