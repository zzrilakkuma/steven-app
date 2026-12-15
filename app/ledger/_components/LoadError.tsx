'use client'

import controls from '../../_ui/controls.module.css'
import styles from '../ledger.module.css'
import LedgerHeader, { type LedgerScreen } from './LedgerHeader'

/** 讀不到資料：一句話加「重試」，切換還在，可以去別的畫面。 */
export default function LoadError({ current, reset }: { current: LedgerScreen; reset: () => void }) {
  return (
    <div className={styles.page}>
      <LedgerHeader current={current} />
      <div className={styles.loadError} role="alert">
        <p className={styles.hint}>讀不到資料</p>
        <button type="button" className={`${controls.textButton} ${controls.press}`} onClick={reset}>
          重試
        </button>
      </div>
    </div>
  )
}
