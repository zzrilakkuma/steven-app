import Link from 'next/link'
import type { HuntTab } from '@/lib/hunt/view'
import { summaryLine } from '@/lib/ui/brandText'
import styles from '../hunt.module.css'
import { GearIcon } from './icons'

const TITLES: Record<Exclude<HuntTab, 'today'>, string> = { before: '之前', favorites: '收藏' }

type Props = {
  tab: HuntTab
  stamp: string
  newToday: number
  runFailed: boolean
  nav: React.ReactNode
}

/** 小報頂端：切換＋設定，日期章＋開頭句（今天）或頁標題（之前、收藏）。開頭句不做動畫。 */
export default function Masthead({ tab, stamp, newToday, runFailed, nav }: Props) {
  return (
    <header className={styles.masthead}>
      <div className={styles.topRow}>
        {nav}
        <Link href="/settings" aria-label="設定" className={`${styles.iconButton} ${styles.press} ${styles.settings}`}>
          <GearIcon />
        </Link>
      </div>
      <div className={styles.head}>
        {tab === 'today' ? (
          <>
            <p className={styles.stamp}>{stamp}</p>
            <h1 className={`brand ${styles.summary}`}>{summaryLine(newToday)}</h1>
          </>
        ) : (
          <h1 className={`brand ${styles.summary}`}>{TITLES[tab]}</h1>
        )}
        {runFailed && <p className={styles.runError}>上次抓 591 失敗，下個整點會再試</p>}
      </div>
    </header>
  )
}
