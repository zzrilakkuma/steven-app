import Link from 'next/link'
import TabNav, { type TabItem } from '../../_ui/TabNav'
import controls from '../../_ui/controls.module.css'
import { BackIcon } from '../../hunt/_components/icons'
import styles from '../ledger.module.css'

export type LedgerScreen = 'month' | 'trend' | 'monthly' | 'charges'

const TABS: TabItem<LedgerScreen>[] = [
  { key: 'month', label: '這個月', href: '/ledger' },
  { key: 'trend', label: '走勢', href: '/ledger/trend' },
  { key: 'monthly', label: '固定支出', href: '/ledger/monthly' },
  { key: 'charges', label: '消費', href: '/ledger/charges' },
]

/**
 * 四個畫面頂端的切換。從走勢點進過去的月份時，左上多一個返回走勢；
 * 這時切換標在「走勢」，因為那個月是走勢底下的一頁，不是「這個月」。
 */
export default function LedgerHeader({ current, back = false }: { current: LedgerScreen; back?: boolean }) {
  return (
    <header className={styles.top}>
      {back && (
        <Link href="/ledger/trend" aria-label="返回走勢" className={`${controls.iconButton} ${controls.press} ${styles.backButton}`}>
          <BackIcon />
        </Link>
      )}
      <TabNav label="記帳分頁" items={TABS} current={current} />
    </header>
  )
}
