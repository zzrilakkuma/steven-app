'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import controls from '../../_ui/controls.module.css'
import { ExternalLinkIcon } from '../../hunt/_components/icons'
import { parseLookupUrl, type AccountDetails } from '@/lib/ledger/accountDetails'
import { formatAmount, parseAmount } from '@/lib/ledger/format'
import { NOTE_MAX, URL_MAX } from '@/lib/ledger/limits'
import { firstMissingTerm, parseFirstMonth, parseTerm } from '@/lib/ledger/loanProgress'
import type { MonthRow } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'
import ExpandRow from './ExpandRow'
import LoanProgressLine from './LoanProgressLine'

/** 每個動作回報有沒有存到；失敗時列自己決定怎麼說，輸入框的字不動。 */
export type RowOps = {
  save: (accountId: number, amount: number, note: string | null) => Promise<boolean>
  unchanged: (accountId: number) => Promise<boolean>
  remove: (accountId: number) => Promise<boolean>
  details: (accountId: number, details: AccountDetails) => Promise<boolean>
}

type Props = {
  row: MonthRow
  /** 'YYYY-MM-01', the month on screen: remaining installments count from it. */
  month: string
  open: boolean
  onToggle: () => void
  onOpen: () => void
  onCollapse: () => void
  ops: RowOps
  /** A liability: it gets the loan fields in its panel. */
  loan?: boolean
  /** Show the 還款進度 line under the row. */
  progress?: boolean
}

const termText = (n: number | null) => (n === null ? '' : String(n))
const monthText = (m: string | null) => (m === null ? '' : m.slice(0, 7))

/** 一個帳戶一列；點一下原地展開：金額、備註、「沒變」、「這個月沒有了」。離開輸入框就存。 */
export default function BalanceRow({ row, month, open, onToggle, onOpen, onCollapse, ops, loan = false, progress = false }: Props) {
  const panelId = `ledger-panel-${row.accountId}`
  const [amountText, setAmountText] = useState(String(row.amount))
  const [noteText, setNoteText] = useState(row.note ?? '')
  const [badAmount, setBadAmount] = useState(false)
  const [failed, setFailed] = useState(false)
  const [originalText, setOriginalText] = useState(row.originalAmount === null ? '' : String(row.originalAmount))
  const [urlText, setUrlText] = useState(row.lookupUrl ?? '')
  const [badOriginal, setBadOriginal] = useState(false)
  const [badUrl, setBadUrl] = useState(false)
  const [termInput, setTermInput] = useState(termText(row.termMonths))
  const [firstInput, setFirstInput] = useState(monthText(row.firstPaymentMonth))
  const [badTerm, setBadTerm] = useState(false)
  const [badFirst, setBadFirst] = useState(false)
  const [detailsFailed, setDetailsFailed] = useState(false)
  const panel = useRef<HTMLDivElement>(null)

  // 伺服器那邊變了（例如復原），而且沒在這一列打字，輸入框就跟著換。沒存到的時候字要留著。
  useEffect(() => {
    if (failed || panel.current?.contains(document.activeElement)) return
    setAmountText(String(row.amount))
    setNoteText(row.note ?? '')
    setBadAmount(false)
  }, [row.amount, row.note, failed])

  useEffect(() => {
    if (detailsFailed || panel.current?.contains(document.activeElement)) return
    setOriginalText(row.originalAmount === null ? '' : String(row.originalAmount))
    setUrlText(row.lookupUrl ?? '')
    setTermInput(termText(row.termMonths))
    setFirstInput(monthText(row.firstPaymentMonth))
    setBadOriginal(false)
    setBadUrl(false)
    setBadTerm(false)
    setBadFirst(false)
  }, [row.originalAmount, row.lookupUrl, row.termMonths, row.firstPaymentMonth, detailsFailed])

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

  async function commitDetails(force = false) {
    const original = originalText.trim() === '' ? null : parseAmount(originalText)
    const url = parseLookupUrl(urlText)
    const termMonths = parseTerm(termInput)
    const firstPaymentMonth = parseFirstMonth(firstInput)
    const originalBad = originalText.trim() !== '' && original === null
    setBadOriginal(originalBad)
    setBadUrl(url.kind === 'invalid')
    setBadTerm(termMonths === undefined)
    setBadFirst(firstPaymentMonth === undefined)
    if (originalBad || url.kind === 'invalid' || termMonths === undefined || firstPaymentMonth === undefined) return
    const next: AccountDetails = { lookupUrl: url.kind === 'ok' ? url.url : null, originalAmount: original, termMonths, firstPaymentMonth }
    const same =
      next.originalAmount === row.originalAmount &&
      next.lookupUrl === row.lookupUrl &&
      next.termMonths === row.termMonths &&
      next.firstPaymentMonth === row.firstPaymentMonth
    if (!force && !detailsFailed && same) return
    const ok = await ops.details(row.accountId, next)
    setDetailsFailed(!ok)
  }

  async function unchanged() {
    if (await ops.unchanged(row.accountId)) onCollapse()
  }

  /** 「填寫」：展開這一列，游標放進第一個還沒填的欄位。 */
  function fill() {
    const field = firstMissingTerm(row)
    flushSync(onOpen) // iPhone 只有在點擊當下 focus 才會跳出鍵盤，所以先讓面板展開
    const input = panel.current?.querySelector<HTMLInputElement>(`[data-term="${field}"]`)
    if (!input) return
    input.focus({ preventScroll: true })
    const opening = document.getElementById(panelId)?.getAnimations() ?? []
    void Promise.allSettled(opening.map((a) => a.finished)).then(() => {
      if (document.activeElement === input) input.scrollIntoView({ block: 'center' })
    })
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
      below={
        progress || (loan && row.lookupUrl) ? (
          <>
            {progress && <LoanProgressLine row={row} month={month} onFill={fill} />}
            {loan && row.lookupUrl && (
          <a
            className={`${controls.textButton} ${controls.press} ${styles.lookupLink}`}
            href={row.lookupUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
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
        <>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>原貸金額</span>
            <input
              className={`${styles.input} ${styles.inputAmount} num`}
              inputMode="numeric"
              autoComplete="off"
              placeholder="例如 950000"
              data-term="originalAmount"
              value={originalText}
              aria-invalid={badOriginal || undefined}
              onChange={(e) => setOriginalText(e.target.value)}
              onBlur={() => commitDetails()}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          <div className={styles.fieldPair}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>總共幾期</span>
              <input
                className={`${styles.input} ${styles.inputAmount} num`}
                inputMode="numeric"
                autoComplete="off"
                placeholder="例如 84"
                data-term="termMonths"
                value={termInput}
                aria-invalid={badTerm || undefined}
                onChange={(e) => setTermInput(e.target.value)}
                onBlur={() => commitDetails()}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>第一期是哪個月</span>
              <input
                className={`${styles.input} num`}
                type="month"
                autoComplete="off"
                data-term="firstPaymentMonth"
                value={firstInput}
                aria-invalid={badFirst || undefined}
                onChange={(e) => setFirstInput(e.target.value)}
                onBlur={() => commitDetails()}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>
          </div>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>查詢網址</span>
            <input
              className={styles.input}
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              placeholder="https://…"
              value={urlText}
              maxLength={URL_MAX + 50}
              aria-invalid={badUrl || undefined}
              onChange={(e) => setUrlText(e.target.value)}
              onBlur={() => commitDetails()}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          {badOriginal && (
            <p className={styles.hint} role="alert">
              原貸金額要寫整數，例如 950000
            </p>
          )}
          {badTerm && (
            <p className={styles.hint} role="alert">
              期數要寫 1 到 600 的整數，例如 84
            </p>
          )}
          {badFirst && (
            <p className={styles.hint} role="alert">
              第一期要選年和月，例如 2024 年 3 月
            </p>
          )}
          {badUrl && (
            <p className={styles.hint} role="alert">
              網址要用 https:// 開頭
            </p>
          )}
          {detailsFailed && (
            <div className={styles.saveError} role="alert">
              <span className={styles.hint}>這筆沒存到</span>
              <button type="button" className={`${controls.textButton} ${controls.press}`} onClick={() => commitDetails(true)}>
                重試
              </button>
            </div>
          )}
        </>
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
