import { formatAmount, formatDelta } from '@/lib/ledger/format'
import type { SideSummary } from '@/lib/ledger/steps'
import styles from '../monthSteps.module.css'

const SIDE = {
  asset: { sign: '＋', name: '資產', unit: '個帳戶', cls: styles.asset },
  liability: { sign: '－', name: '負債', unit: '筆', cls: styles.liability },
} as const

/** 資產或負債的一夾：有色的底，上面是符號、名稱、總額與小字，裡面放原本的白組。 */
export default function SidePanel({
  summary,
  showCarried,
  children,
}: {
  summary: SideSummary
  /** 分步驟時才說還有幾個沿用上月；結好了之後只數個數。 */
  showCarried: boolean
  children: React.ReactNode
}) {
  const s = SIDE[summary.side]
  const sub = `${summary.count} ${s.unit}${showCarried && summary.carried > 0 ? `・${summary.carried} ${summary.side === 'asset' ? '個' : '筆'}沿用上月` : ''}`
  return (
    <section id={`ledger-side-${summary.side}`} className={`${styles.side} ${s.cls}`} aria-label={s.name}>
      <div className={styles.sideHead}>
        <span className={styles.sign} aria-hidden="true">
          {s.sign}
        </span>
        <h2 className={styles.sideName}>{s.name}</h2>
        <span className={`${styles.sideTotal} num`}>{formatAmount(summary.total)}</span>
        <p className={styles.sideSub}>
          <span>{sub}</span>
          {summary.delta !== null && <span className={`${styles.sideDelta} num`}>比上次 {formatDelta(summary.delta)}</span>}
        </p>
      </div>
      {children}
    </section>
  )
}
