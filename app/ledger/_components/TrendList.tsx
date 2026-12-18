import Link from 'next/link'
import controls from '../../_ui/controls.module.css'
import { closedOnLabel, formatAmount, monthLabel } from '@/lib/ledger/format'
import type { TrendRow } from '@/lib/ledger/trendView'
import styles from '../ledger.module.css'

/** 月份清單，新到舊：月份、資產、負債、淨值。點一個月進那個月的快照。 */
export default function TrendList({ rows }: { rows: TrendRow[] }) {
  return (
    <>
      <div className={styles.monthHead} aria-hidden="true">
        <span>月份</span>
        <span>資產</span>
        <span>負債</span>
        <span>淨值</span>
      </div>
      <ul className={styles.rows}>
        {rows.map((r) => (
          <li key={r.month} className={styles.row}>
            <Link href={`/ledger?month=${r.month.slice(0, 7)}`} prefetch={false} className={`${styles.monthLink} ${controls.press}`}>
              <span className={styles.monthCell}>
                <span className="num">{monthLabel(r.month)}</span>
                <span className={`${styles.monthClosed} num`}>{r.closedOn ? `${closedOnLabel(r.closedOn)} 結` : '還沒結'}</span>
              </span>
              <span className={`${styles.monthFigure} num`}>{formatAmount(r.assets)}</span>
              <span className={`${styles.monthFigure} num`}>{formatAmount(r.liabilities)}</span>
              <span className={`${styles.monthFigure} ${styles.monthNet} num`}>{formatAmount(r.net)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
