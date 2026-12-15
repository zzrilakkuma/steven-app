import styles from './hunt.module.css'

/** 與列同形的骨架；300ms 內不出現（CSS animation-delay）。 */
export default function Loading() {
  return (
    <div className={`${styles.page} ${styles.skeleton}`} aria-busy="true" aria-label="載入中">
      <div className={styles.masthead}>
        <span className={`${styles.bone} ${styles.boneSummary}`} />
      </div>
      {[0, 1].map((g) => (
        <div key={g} className={styles.group}>
          {[0, 1].map((r) => (
            <div key={r} className={styles.rowLink}>
              <span className={styles.photo} />
              <span className={styles.boneBody}>
                <span className={`${styles.bone} ${styles.boneLine1}`} />
                <span className={`${styles.bone} ${styles.boneLine2}`} />
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
