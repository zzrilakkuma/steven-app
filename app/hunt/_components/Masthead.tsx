import Link from 'next/link'
import type { HuntScreen } from '@/lib/hunt/view'
import { summaryLine } from '@/lib/ui/brandText'
import styles from '../hunt.module.css'
import { GearIcon } from './icons'


type Props = {
  tab: HuntScreen
  stamp: string
  newToday: number
  status: string | null
  nav: React.ReactNode
}

/** 小報頂端：切換＋設定，日期章＋開頭句（全部）或頁標題（收藏、地圖）。開頭句不做動畫。 */
export default function Masthead({ tab, stamp, newToday, status, nav }: Props) {
  return (
    <header className={styles.masthead}>
      <div className={styles.topRow}>
        {nav}
        <Link href="/settings" aria-label="設定" className={`${styles.iconButton} ${styles.press} ${styles.settings}`}>
          <GearIcon />
        </Link>
      </div>
      <div className={styles.head}>
        {tab === 'all' ? (
          <>
            <p className={styles.stamp}>{stamp}</p>
            <h1 className={`brand ${styles.summary}`}>{summaryLine(newToday)}</h1>
          </>
        ) : (
          <h1 className={`brand ${styles.summary}`}>{tab === 'map' ? '地圖' : '收藏'}</h1>
        )}
        {status && <p className={styles.runError}>{status}</p>}
      </div>
    </header>
  )
}
