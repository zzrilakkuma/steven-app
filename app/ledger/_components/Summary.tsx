import { formatAmount, formatDelta } from '@/lib/ledger/format'
import type { MonthView } from '@/lib/ledger/monthView'
import controls from '../../_ui/controls.module.css'
import styles from '../monthSteps.module.css'

const LINES = [
  { key: 'assets', side: 'asset', sign: '＋', label: '資產', cls: `${styles.sumLine} ${styles.asset}` },
  { key: 'liabilities', side: 'liability', sign: '－', label: '負債', cls: `${styles.sumLine} ${styles.liability}` },
  { key: 'net', side: null, sign: '＝', label: '淨值', cls: `${styles.sumLine} ${styles.sumNet}` },
] as const

/**
 * 資產 ＋ 負債 ＝ 淨值：一道算式，各帶跟上次的差額。不動畫；負數只用減號。
 * `jump`：下面就是資產和負債兩夾時，那兩行是連結，點了直接到那一夾（負債在所有資產下面，不用一路捲）。
 */
export default function Summary({ view, inCard = false, jump = false }: { view: MonthView; inCard?: boolean; jump?: boolean }) {
  return (
    <dl className={inCard ? `${styles.sum} ${styles.sumInCard}` : styles.sum} aria-label="這個月的總額">
      {LINES.map(({ key, side, sign, label, cls }) => (
        <div key={key} className={cls}>
          <span className={styles.sign} aria-hidden="true">
            {sign}
          </span>
          <dt className={styles.sumLabel}>
            {jump && side ? (
              <a className={styles.sumJump} href={`#ledger-side-${side}`}>
                {label}
                <svg className={`${controls.icon} ${styles.sumJumpIcon}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M12 5v13M6 12.5l6 6 6-6" />
                </svg>
              </a>
            ) : (
              label
            )}
          </dt>
          <dd className={`${styles.sumValue} num`}>{formatAmount(view.totals[key])}</dd>
          {view.delta && <dd className={`${styles.sumDelta} num`}>比上次 {formatDelta(view.delta[key])}</dd>}
        </div>
      ))}
    </dl>
  )
}
