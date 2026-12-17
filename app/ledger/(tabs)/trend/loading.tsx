import group from '../../../_ui/group.module.css'
import LedgerHeader from '../../_components/LedgerHeader'
import styles from '../../ledger.module.css'

/** 與走勢同形的骨架：一塊圖加幾列；300ms 內不出現。 */
export default function Loading() {
  return (
    <div className={`${styles.page} ${styles.skeleton}`} aria-busy="true" aria-label="載入中">
      <LedgerHeader current="trend" />
      <div className={group.group}>
        <div className={styles.boneRows}>
          <span className={`${styles.bone} ${styles.boneChart}`} />
        </div>
      </div>
      <div className={group.group}>
        <div className={styles.boneRows}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`${styles.bone} ${styles.boneLine}`} />
          ))}
        </div>
      </div>
    </div>
  )
}
