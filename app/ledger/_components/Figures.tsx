import { formatAmount, formatDelta } from '@/lib/ledger/format'
import type { MonthView } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'

const LINES = [
  ['資產', 'assets'],
  ['負債', 'liabilities'],
  ['淨值', 'net'],
] as const

/** 資產、負債、淨值三行，各帶跟上次的差額。純文字、系統字、不動畫；負數只用減號。 */
export default function Figures({ view }: { view: MonthView }) {
  return (
    <dl className={styles.figures} aria-label="這個月的總額">
      {LINES.map(([label, key]) => (
        <div key={key} className={styles.figure}>
          <dt>{label}</dt>
          <dd className={`${styles.figureValue} num`}>{formatAmount(view.totals[key])}</dd>
          <dd className={`${styles.figureDelta} num`}>{view.delta ? `比上次 ${formatDelta(view.delta[key])}` : ''}</dd>
        </div>
      ))}
    </dl>
  )
}
