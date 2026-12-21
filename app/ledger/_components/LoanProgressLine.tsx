import { loanProgress, progressParts } from '@/lib/ledger/loanProgress'
import type { MonthRow } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'

/** 負債列下面的還款進度：一行「已還 36%・剩 51 期・2031/02 還清」，有原貸金額時再加一條已還多少的細條。 */
export default function LoanProgressLine({ row, month }: { row: MonthRow; month: string }) {
  const p = loanProgress(row, month)
  return (
    <div className={styles.progress}>
      <p className={`${styles.progressText} num`}>{progressParts(p).join('・')}</p>
      {p.paidPercent !== null && (
        <div className={styles.progressTrack} aria-hidden>
          <div className={styles.progressFill} style={{ inlineSize: `${p.paidPercent}%` }} />
        </div>
      )}
    </div>
  )
}
