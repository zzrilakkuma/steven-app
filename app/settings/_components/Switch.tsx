import styles from '../settings.module.css'

type Props = {
  checked: boolean
  disabled?: boolean
  busy?: boolean
  labelledBy: string
  describedBy?: string
  onChange: (next: boolean) => void
}

/** M3 開關：按下 short3 回饋，圓點移動與變色也是 short3（reduce-motion 時直接切換）。 */
export default function Switch({ checked, disabled, busy, labelledBy, describedBy, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      aria-busy={busy || undefined}
      className={styles.switch}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.track}>
        <span className={styles.thumb} />
      </span>
    </button>
  )
}
