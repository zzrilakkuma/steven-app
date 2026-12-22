import controls from '../../_ui/controls.module.css'
import { firstMissingTerm, loanProgress, progressParts } from '@/lib/ledger/loanProgress'
import type { MonthRow } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'

/**
 * 負債列下面的還款進度：一行「已還 36%・剩 51 期・2031/02 還清」，有原貸金額時再加一條已還多少的細條。
 * 還有「待填」時整行是按鈕，右邊寫「填寫」，點了就去填。
 */
export default function LoanProgressLine({ row, month, onFill }: { row: MonthRow; month: string; onFill: () => void }) {
  const p = loanProgress(row, month)
  const text = progressParts(p).join('・')
  return (
    <div className={styles.progress}>
      {firstMissingTerm(row) ? (
        <button type="button" className={`${styles.fillButton} ${controls.press}`} onClick={onFill}>
          <span className={`${styles.progressText} num`}>{text}</span>
          <span className={styles.fillPill}>填寫</span>
        </button>
      ) : (
        <p className={`${styles.progressText} num`}>{text}</p>
      )}
      {p.paidPercent !== null && (
        <div className={styles.progressTrack} aria-hidden>
          <div className={styles.progressFill} style={{ inlineSize: `${p.paidPercent}%` }} />
        </div>
      )}
    </div>
  )
}
