import { STEP_INFO, type MonthStep } from '@/lib/ledger/steps'
import styles from '../monthSteps.module.css'

/** 固定在底部導覽上面的步驟列：上一步、下一步；最後一步的主按鈕是「結好了」。 */
export default function StepBar({
  step,
  onGo,
  onClose,
}: {
  step: MonthStep
  onGo: (step: MonthStep) => void
  onClose: () => void
}) {
  const { prev, next } = STEP_INFO[step]
  return (
    // data-step-bar：復原小條看到它就再往上讓一格（undoBar.module.css）
    <div className={styles.bar} data-step-bar>
      <div className={styles.barInner}>
        {prev && (
          <button type="button" className={styles.prev} onClick={() => onGo(prev)}>
            上一步
          </button>
        )}
        {next ? (
          <button type="button" className={styles.next} onClick={() => onGo(next)}>
            下一步：{STEP_INFO[next].label}
          </button>
        ) : (
          <button type="button" className={styles.next} onClick={onClose}>
            結好了
          </button>
        )}
      </div>
    </div>
  )
}
