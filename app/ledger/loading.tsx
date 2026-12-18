import LedgerHeader from './_components/LedgerHeader'
import group from '../_ui/group.module.css'
import styles from './ledger.module.css'

/** 與新版面同形的骨架：頂端卡片（月份、一行），再一塊列；300ms 內不出現（CSS animation-delay）。 */
export default function Loading() {
  return (
    <>
      <div className={`${styles.page} ${styles.skeleton}`} aria-busy="true" aria-label="載入中">
        <LedgerHeader current="month" />
        <div className={styles.summary}>
          <div className={styles.head}>
            <span className={`${styles.bone} ${styles.boneMonth}`} />
          </div>
          <div className={styles.boneRows}>
            <span className={`${styles.bone} ${styles.boneLine}`} />
          </div>
        </div>
        <div className={group.group}>
          <div className={styles.boneRows}>
            {[0, 1, 2, 3].map((r) => (
              <span key={r} className={`${styles.bone} ${styles.boneLine}`} />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
