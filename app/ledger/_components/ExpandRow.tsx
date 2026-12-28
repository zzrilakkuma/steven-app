import type { Ref } from 'react'
import controls from '../../_ui/controls.module.css'
import expand from '../../_ui/expand.module.css'
import styles from '../ledger.module.css'

type Props = {
  panelId: string
  open: boolean
  onToggle: () => void
  name: string
  /** 名稱下面的小字（沿用上月、扣款帳戶…）。 */
  sub?: string | null
  /** 已經排好的金額文字。 */
  amount: string
  panelRef?: Ref<HTMLDivElement>
  /** 緊接在列下面的一句話（例如貸款比上個月多）；在面板上面，展不展開都看得到。 */
  notice?: React.ReactNode
  /** 面板下面的東西（例如貸款的三格和「到銀行查」）；不在按鈕裡面，展不展開都看得到。 */
  below?: React.ReactNode
  /** 展開的面板內容。 */
  children: React.ReactNode
}

/** 一列：名稱（最多兩行）、小字、金額；點一下原地展開面板。這個月的帳戶列和固定支出的列共用。 */
export default function ExpandRow({ panelId, open, onToggle, name, sub, amount, panelRef, notice, below, children }: Props) {
  return (
    <li className={styles.row} data-open={open ? '' : undefined}>
      <button
        type="button"
        className={`${styles.rowButton} ${controls.press}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <span className={styles.rowMain}>
          <span className={styles.name}>{name}</span>
          {sub && <span className={styles.sub}>{sub}</span>}
        </span>
        <span className={`${styles.amount} num`}>{amount}</span>
      </button>
      {notice}
      <div id={panelId} className={`${expand.expand}`} data-open={open ? '' : undefined} inert={!open}>
        <div className={expand.expandClip}>
          <div ref={panelRef} className={styles.panel}>
            {children}
          </div>
        </div>
      </div>
      {below}
    </li>
  )
}
