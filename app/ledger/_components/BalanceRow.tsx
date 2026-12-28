'use client'

import { useEffect, useRef, useState } from 'react'
import controls from '../../_ui/controls.module.css'
import { ExternalLinkIcon, InfoIcon } from '../../hunt/_components/icons'
import type { AccountDetails } from '@/lib/ledger/accountDetails'
import { formatAmount, parseAmount } from '@/lib/ledger/format'
import { NOTE_MAX } from '@/lib/ledger/limits'
import type { MonthRow } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'
import ExpandRow from './ExpandRow'
import LoanTerms from './LoanTerms'

/** 每個動作回報有沒有存到；失敗時列自己決定怎麼說，輸入框的字不動。 */
export type RowOps = {
  save: (accountId: number, amount: number, note: string | null) => Promise<boolean>
  unchanged: (accountId: number) => Promise<boolean>
  remove: (accountId: number) => Promise<boolean>
  details: (accountId: number, details: AccountDetails) => Promise<boolean>
}

type Props = {
  row: MonthRow
  open: boolean
  onToggle: () => void
  termsOpen: boolean
  onOpenTerms: () => void
  onCollapse: () => void
  ops: RowOps
  /** A liability: it has loan details (貸款資料) of its own, in a second panel. */
  loan?: boolean
  /** A loan that owes this much more than the month before: the row asks whether that is right. */
  rise?: number | null
}

/** 一個帳戶一列；點一下原地展開：金額、備註、「沒變」、「這個月沒有了」。離開輸入框就存。 */
export default function BalanceRow({ row, open, onToggle, termsOpen, onOpenTerms, onCollapse, ops, loan = false, rise = null }: Props) {
  const panelId = `ledger-panel-${row.accountId}`
  const [amountText, setAmountText] = useState(String(row.amount))
  const [noteText, setNoteText] = useState(row.note ?? '')
  const [badAmount, setBadAmount] = useState(false)
  const [failed, setFailed] = useState(false)
  const panel = useRef<HTMLDivElement>(null)

  // 伺服器那邊變了（例如復原），而且沒在這一列打字，輸入框就跟著換。沒存到的時候字要留著。
  useEffect(() => {
    if (failed || panel.current?.contains(document.activeElement)) return
    setAmountText(String(row.amount))
    setNoteText(row.note ?? '')
    setBadAmount(false)
  }, [row.amount, row.note, failed])

  async function commit(force = false) {
    const amount = parseAmount(amountText)
    if (amount === null) {
      setBadAmount(true)
      return
    }
    setBadAmount(false)
    const note = noteText.trim() === '' ? null : noteText.trim()
    if (!force && !failed && amount === row.amount && note === row.note) return
    const ok = await ops.save(row.accountId, amount, note)
    setFailed(!ok)
  }

  async function unchanged() {
    if (await ops.unchanged(row.accountId)) onCollapse()
  }

  const showOriginal = loan && row.originalAmount !== null && !row.name.includes('原貸')
  const sub = [showOriginal ? `原貸 ${formatAmount(row.originalAmount!)}` : null, row.state === 'carried' ? '沿用上月' : null, row.note]
    .filter(Boolean)
    .join('・')

  return (
    <ExpandRow
      panelId={panelId}
      open={open}
      onToggle={onToggle}
      name={row.name}
      sub={sub}
      amount={formatAmount(row.amount)}
      panelRef={panel}
      notice={
        rise !== null && (
          <p className={styles.riseAsk} role="status">
            <InfoIcon className={styles.riseIcon} />
            比上個月多 {formatAmount(rise)}，確定嗎？
          </p>
        )
      }
      below={
        loan ? (
          <>
            <LoanTerms
              row={row}
              panelId={`${panelId}-terms`}
              open={termsOpen}
              onCollapse={onCollapse}
              save={ops.details}
            />
            {row.lookupUrl && (
              <a className={`${controls.textButton} ${controls.press} ${styles.lookupLink}`} href={row.lookupUrl} target="_blank" rel="noopener noreferrer">
                到銀行查
                <ExternalLinkIcon className={styles.lookupIcon} />
              </a>
            )}
          </>
        ) : null
      }
    >
      <label className={styles.field}>
        <span className={styles.fieldLabel}>這個月的金額</span>
        <input
          className={`${styles.input} ${styles.inputAmount} num`}
          inputMode="numeric"
          autoComplete="off"
          value={amountText}
          aria-invalid={badAmount || undefined}
          onChange={(e) => setAmountText(e.target.value)}
          onBlur={() => commit()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>備註</span>
        <input
          className={styles.input}
          value={noteText}
          maxLength={NOTE_MAX}
          placeholder="可不填"
          autoComplete="off"
          onChange={(e) => setNoteText(e.target.value)}
          onBlur={() => commit()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
      {loan && (
        <button type="button" className={`${controls.textButton} ${controls.press} ${styles.termsButton}`} onClick={onOpenTerms}>
          貸款資料
        </button>
      )}
      {badAmount && (
        <p className={styles.hint} role="alert">
          金額要寫整數，例如 12000
        </p>
      )}
      {failed && (
        <div className={styles.saveError} role="alert">
          <span className={styles.hint}>這筆沒存到</span>
          <button type="button" className={`${controls.textButton} ${controls.press}`} onClick={() => commit(true)}>
            重試
          </button>
        </div>
      )}
      <div className={styles.panelActions}>
        <button type="button" className={`${controls.textButton} ${controls.press}`} onClick={unchanged}>
          沒變
        </button>
        <button
          type="button"
          className={`${controls.textButton} ${controls.press} ${styles.quiet}`}
          onClick={() => {
            onCollapse()
            void ops.remove(row.accountId)
          }}
        >
          這個月沒有了
        </button>
      </div>
    </ExpandRow>
  )
}
