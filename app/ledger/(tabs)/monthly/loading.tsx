import group from '../../../_ui/group.module.css'
import LedgerHeader from '../../_components/LedgerHeader'
import styles from '../../ledger.module.css'

/** 與列同形的骨架；300ms 內不出現（CSS animation-delay）。 */
export default function Loading() {
  return (
    <div className={`${styles.page} ${styles.skeleton}`} aria-busy="true" aria-label="載入中">
      <LedgerHeader current="monthly" />
      <div className={styles.summary}>
        <div className={styles.head}>
          <span className={`${styles.bone} ${styles.boneMonth}`} />
        </div>
      </div>
      {[0, 1].map((g) => (
        <div key={g} className={group.group}>
          <div className={styles.boneRows}>
            {[0, 1, 2].map((r) => (
              <span key={r} className={`${styles.bone} ${styles.boneLine}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
