import Link from 'next/link'
import controls from '../../_ui/controls.module.css'
import { neighbours, stepHref, type FlowStep } from '@/lib/ledger/closeFlow'
import ledger from '../ledger.module.css'
import styles from './close.module.css'

/** 底部那一條的主要按鈕樣式（連結和按鈕共用）。 */
export const nextClass = `${controls.primaryButton} ${controls.press} ${styles.next}`

/**
 * 月結流程的底部：左邊「上一步」，右邊是這一步的主要動作。沒給 action 就是「下一步：…」。
 * 帶 data-bottom-nav：復原小條會坐在這一條上面（高度跟底部導覽一樣）。
 */
export default function FlowFooter({ step, action }: { step: FlowStep; action?: React.ReactNode }) {
  const { prev, next } = neighbours(step)
  return (
    <>
      <div className={styles.spacer} aria-hidden="true" />
      <div className={styles.bar} data-bottom-nav>
        <div className={styles.barInner}>
          {prev && (
            <Link href={stepHref(prev.key)} className={`${controls.textButton} ${controls.press} ${ledger.linkButton} ${styles.prev}`}>
              上一步
            </Link>
          )}
          {action ??
            (next && (
              <Link href={stepHref(next.key)} className={nextClass}>
                下一步：{next.label}
              </Link>
            ))}
        </div>
      </div>
    </>
  )
}
