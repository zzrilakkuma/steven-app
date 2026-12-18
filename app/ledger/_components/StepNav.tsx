import { STEPS, STEP_INFO, type MonthStep } from '@/lib/ledger/steps'
import styles from '../monthSteps.module.css'

/** 三格步驟列：1 資產、2 負債、3 看結果。每一格都是按鈕，隨時點得到；走過的格子打勾。 */
export default function StepNav({ current, onSelect }: { current: MonthStep; onSelect: (step: MonthStep) => void }) {
  const at = STEPS.indexOf(current)
  return (
    <ol className={styles.steps} aria-label="月結步驟">
      {STEPS.map((step, i) => {
        const done = i < at
        return (
          <li key={step}>
            <button
              type="button"
              className={done ? `${styles.step} ${styles.stepDone}` : styles.step}
              aria-current={step === current ? 'step' : undefined}
              onClick={() => onSelect(step)}
            >
              <span className={styles.stepNumber} aria-hidden="true">
                {done ? (
                  <svg className={styles.tick} viewBox="0 0 16 16">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              {STEP_INFO[step].label}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
