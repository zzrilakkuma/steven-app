import { formatAmount, formatDelta } from '@/lib/ledger/format'
import type { MonthView } from '@/lib/ledger/monthView'
import styles from '../monthSteps.module.css'

const LINES = [
  { key: 'assets', sign: '＋', label: '資產', cls: `${styles.sumLine} ${styles.asset}` },
  { key: 'liabilities', sign: '－', label: '負債', cls: `${styles.sumLine} ${styles.liability}` },
  { key: 'net', sign: '＝', label: '淨值', cls: `${styles.sumLine} ${styles.sumNet}` },
] as const

/** 資產 ＋ 負債 ＝ 淨值：一道算式，各帶跟上次的差額。純文字、不動畫；負數只用減號。 */
export default function Summary({ view, inCard = false }: { view: MonthView; inCard?: boolean }) {
  return (
    <dl className={inCard ? `${styles.sum} ${styles.sumInCard}` : styles.sum} aria-label="這個月的總額">
      {LINES.map(({ key, sign, label, cls }) => (
        <div key={key} className={cls}>
          <span className={styles.sign} aria-hidden="true">
            {sign}
          </span>
          <dt className={styles.sumLabel}>{label}</dt>
          <dd className={`${styles.sumValue} num`}>{formatAmount(view.totals[key])}</dd>
          {view.delta && <dd className={`${styles.sumDelta} num`}>比上次 {formatDelta(view.delta[key])}</dd>}
        </div>
      ))}
    </dl>
  )
}
