import styles from './group.module.css'

/** 白面加框線的組：標題在左，數量或小計在右，內容（列）由呼叫端放進來。 */
export default function GroupShell({
  id,
  title,
  count,
  children,
}: {
  id: string
  title: string
  count: string
  children?: React.ReactNode
}) {
  return (
    <section className={styles.group} aria-labelledby={id}>
      <h2 id={id} className={styles.groupHead}>
        {title}
        <span className={styles.groupCount}>{count}</span>
      </h2>
      {children}
    </section>
  )
}

export const groupStyles = styles
