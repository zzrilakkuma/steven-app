'use client'

import { useEffect, useRef, useState } from 'react'
import controls from '../../_ui/controls.module.css'
import { formatAmount, monthLabel, parseAmount } from '@/lib/ledger/format'
import { NAME_MAX } from '@/lib/ledger/limits'
import type { ActiveRow } from '@/lib/ledger/recurringView'
import styles from '../ledger.module.css'
import ExpandRow from './ExpandRow'

/** 每個動作回報有沒有存到；失敗時列自己決定怎麼說，輸入框的字不動。 */
export type RecurringOps = {
  amount: (row: ActiveRow, amount: number) => Promise<boolean>
  payFrom: (row: ActiveRow, payFrom: string | null) => Promise<boolean>
  stop: (row: ActiveRow) => Promise<boolean>
  resume: (row: ActiveRow) => Promise<boolean>
}

type Props = { row: ActiveRow; month: string; payFromListId: string; open: boolean; onToggle: () => void; onCollapse: () => void; ops: RecurringOps }

/** 一項固定支出一列：名稱、金額、扣款帳戶；點一下原地展開：改金額、改扣款帳戶、「不付了」。離開輸入框就存。 */
export default function RecurringRowItem({ row, month, payFromListId, open, onToggle, onCollapse, ops }: Props) {
  const [amountText, setAmountText] = useState(String(row.amount))
  const [payFromText, setPayFromText] = useState(row.payFrom ?? '')
  const [badAmount, setBadAmount] = useState(false)
  const [failed, setFailed] = useState<'amount' | 'payFrom' | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  // 伺服器那邊變了（例如復原），而且沒在這一列打字，輸入框就跟著換。沒存到的時候字要留著。
  useEffect(() => {
    if (failed || panel.current?.contains(document.activeElement)) return
    setAmountText(String(row.amount))
    setPayFromText(row.payFrom ?? '')
    setBadAmount(false)
  }, [row.amount, row.payFrom, failed])

  async function commitAmount(force = false) {
    const amount = parseAmount(amountText)
    if (amount === null) return setBadAmount(true)
    setBadAmount(false)
    if (!force && failed !== 'amount' && amount === row.amount) return
    setFailed((await ops.amount(row, amount)) ? null : 'amount')
  }

  async function commitPayFrom(force = false) {
    const next = payFromText.trim() === '' ? null : payFromText.trim()
    if (!force && failed !== 'payFrom' && next === row.payFrom) return
    setFailed((await ops.payFrom(row, next)) ? null : 'payFrom')
  }

  const sub = [
    row.payFrom,
    row.accountName && row.accountName !== row.name ? `還 ${row.accountName}` : null,
    row.previousAmount !== null ? `之前 ${formatAmount(row.previousAmount)}` : null,
    row.endsThisMonth ? '這個月是最後一次' : row.endMonth ? `到 ${monthLabel(row.endMonth)}` : null,
  ]
    .filter(Boolean)
    .join('・')

  return (
    <ExpandRow
      panelId={`recurring-panel-${row.id}`}
      open={open}
      onToggle={onToggle}
      name={row.name}
      sub={sub}
      amount={formatAmount(row.amount)}
      panelRef={panel}
    >
      <label className={styles.field}>
        <span className={styles.fieldLabel}>每月金額</span>
        <input
          className={`${styles.input} ${styles.inputAmount} num`}
          inputMode="numeric"
          autoComplete="off"
          value={amountText}
          aria-invalid={badAmount || undefined}
          onChange={(e) => setAmountText(e.target.value)}
          onBlur={() => commitAmount()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {row.startMonth < month && <p className={styles.hint}>改了從這個月起算，之前的照舊</p>}
      <label className={styles.field}>
        <span className={styles.fieldLabel}>扣款帳戶</span>
        <input
          className={styles.input}
          value={payFromText}
          maxLength={NAME_MAX}
          list={payFromListId}
          placeholder="可不填"
          autoComplete="off"
          onChange={(e) => setPayFromText(e.target.value)}
          onBlur={() => commitPayFrom()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {badAmount && (
        <p className={styles.hint} role="alert">
          金額要寫整數，例如 1200
        </p>
      )}
      {failed && (
        <div className={styles.saveError} role="alert">
          <span className={styles.hint}>這筆沒存到</span>
          <button
            type="button"
            className={`${controls.textButton} ${controls.press}`}
            onClick={() => (failed === 'amount' ? commitAmount(true) : commitPayFrom(true))}
          >
            重試
          </button>
        </div>
      )}
      <div className={styles.panelActions}>
        {row.endsThisMonth ? (
          <button type="button" className={`${controls.textButton} ${controls.press}`} onClick={() => void ops.resume(row)}>
            還是要付
          </button>
        ) : (
          <button
            type="button"
            className={`${controls.textButton} ${controls.press} ${styles.quiet}`}
            onClick={() => {
              onCollapse()
              void ops.stop(row)
            }}
          >
            不付了
          </button>
        )}
      </div>
    </ExpandRow>
  )
}
