import Link from 'next/link'
import controls from '../../_ui/controls.module.css'
import { BackIcon } from '../../hunt/_components/icons'
import { FLOW_STEPS, stepHref, stepIndex, type FlowStep } from '@/lib/ledger/closeFlow'
import ledger from '../ledger.module.css'
import styles from './close.module.css'

/**
 * 月結流程的頂端：左上回「這個月」，右邊是四個步驟。步驟不擋人，哪一步都可以直接點；
 * 改的東西當下就存了，所以中途離開不會掉資料。current 是 null 時（載入、讀不到）不標目前步驟。
 */
export default function FlowHeader({ current }: { current: FlowStep | null }) {
  const at = current === null ? -1 : stepIndex(current)
  return (
    <header className={ledger.top}>
      <Link href="/ledger" aria-label="回這個月" className={styles.back}>
        <BackIcon />
      </Link>
      <nav className={styles.steps} aria-label="月結步驟">
        <ol className={styles.stepList}>
          {FLOW_STEPS.map((s, i) => (
            <li key={s.key} className={styles.step}>
              <Link
                href={stepHref(s.key)}
                className={`${styles.stepLink} ${controls.press}`}
                aria-current={i === at ? 'step' : undefined}
                data-done={i < at ? '' : undefined}
              >
                <span className={styles.marker} aria-hidden="true">
                  {i + 1}
                </span>
                {s.label}
              </Link>
            </li>
          ))}
        </ol>
      </nav>
    </header>
  )
}
