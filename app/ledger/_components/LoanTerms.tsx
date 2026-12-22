'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import controls from '../../_ui/controls.module.css'
import expand from '../../_ui/expand.module.css'
import { parseLookupUrl, type AccountDetails } from '@/lib/ledger/accountDetails'
import { parseAmount } from '@/lib/ledger/format'
import { URL_MAX } from '@/lib/ledger/limits'
import { loanCells, loanProgress, parseFirstMonth, parseTerm, type LoanField } from '@/lib/ledger/loanProgress'
import type { MonthRow } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'
import loan from '../loan.module.css'

type Props = {
  row: MonthRow
  /** 'YYYY-MM-01', the month on screen: remaining installments count from it. */
  month: string
  /** Show the three cells under the row. Without them the panel opens from the row's own panel. */
  cells: boolean
  panelId: string
  open: boolean
  onOpen: () => void
  onCollapse: () => void
  save: (accountId: number, details: AccountDetails) => Promise<boolean>
}

const termText = (n: number | null) => (n === null ? '' : String(n))
const monthText = (m: string | null) => (m === null ? '' : m.slice(0, 7))

/**
 * 一筆貸款自己的資料（每個月都一樣）：上面三格，下面是點開來填的地方。
 * 還沒填的那格寫欄位名稱和「待填」，填好了同一格就換成答案；點哪一格，游標就到哪一欄。
 */
export default function LoanTerms({ row, month, cells, panelId, open, onOpen, onCollapse, save }: Props) {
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
  /** 最近一次儲存（離開欄位時存的）；「好了」等它存好才收起來。 */
  const saving = useRef<Promise<boolean>>(Promise.resolve(true))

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

  /** 回報欄位都對、也存好了沒有。 */
  async function commitDetails(force = false): Promise<boolean> {
    const original = originalText.trim() === '' ? null : parseAmount(originalText)
    const url = parseLookupUrl(urlText)
    const termMonths = parseTerm(termInput)
    const firstPaymentMonth = parseFirstMonth(firstInput)
    const originalBad = originalText.trim() !== '' && original === null
    setBadOriginal(originalBad)
    setBadUrl(url.kind === 'invalid')
    setBadTerm(termMonths === undefined)
    setBadFirst(firstPaymentMonth === undefined)
    if (originalBad || url.kind === 'invalid' || termMonths === undefined || firstPaymentMonth === undefined) return false
    const next: AccountDetails = { lookupUrl: url.kind === 'ok' ? url.url : null, originalAmount: original, termMonths, firstPaymentMonth }
    const same =
      next.originalAmount === row.originalAmount &&
      next.lookupUrl === row.lookupUrl &&
      next.termMonths === row.termMonths &&
      next.firstPaymentMonth === row.firstPaymentMonth
    if (!force && !detailsFailed && same) return saving.current
    saving.current = save(row.accountId, next)
    const ok = await saving.current
    setDetailsFailed(!ok)
    return ok
  }

  /** 點一格：展開，游標放進那一欄。 */
  function edit(field: LoanField) {
    flushSync(onOpen) // iPhone 只有在點擊當下 focus 才會跳出鍵盤，所以先讓面板展開
    const input = panel.current?.querySelector<HTMLInputElement>(`[data-field="${field}"]`)
    if (!input) return
    input.focus({ preventScroll: true })
    const opening = document.getElementById(panelId)?.getAnimations() ?? []
    void Promise.allSettled(opening.map((a) => a.finished)).then(() => {
      if (document.activeElement === input) input.scrollIntoView({ block: 'center' })
    })
  }

  async function done() {
    if (await commitDetails()) onCollapse()
  }

  const { paidPercent, paidOff } = loanProgress(row, month)

  return (
    <>
      {cells && (
        <div className={loan.strip}>
          {paidPercent !== null && (
            <div className={loan.track} aria-hidden>
              <div className={loan.fill} style={{ inlineSize: `${paidPercent}%` }} />
            </div>
          )}
          <div className={loan.cells}>
            {paidOff && <p className={loan.paidOff}>還清了</p>}
            {loanCells(row, month).map((c) => (
              <button
                key={c.field}
                type="button"
                className={`${loan.cell} ${controls.press}`}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => edit(c.field)}
              >
                <span className={loan.label}>{c.label}</span>{' '}
                <span className={c.value === null ? loan.blank : `${loan.value} num`}>{c.value ?? '待填'}</span>
              </button>
            ))}
            <button
              type="button"
              className={`${controls.iconButton} ${controls.press} ${loan.toggle}`}
              aria-label="貸款資料"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={open ? onCollapse : onOpen}
            >
              <svg className={`${controls.icon} ${loan.chevron}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M7 10l5 5 5-5" />
              </svg>
            </button>
          </div>
        </div>
      )}
      <div id={panelId} className={expand.expand} data-open={open ? '' : undefined} inert={!open}>
        <div className={expand.expandClip}>
          <div ref={panel} className={styles.panel}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>原貸金額</span>
              <input
                className={`${styles.input} ${styles.inputAmount} num`}
                inputMode="numeric"
                autoComplete="off"
                placeholder="例如 950000"
                data-field="originalAmount"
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
                  data-field="termMonths"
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
                  data-field="firstPaymentMonth"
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
            <div className={styles.panelActions}>
              {/* 按下時先不讓欄位失去焦點：錯誤提示一消失按鈕就會移位，這一下會點空 */}
              <button type="button" className={`${controls.textButton} ${controls.press}`} onMouseDown={(e) => e.preventDefault()} onClick={done}>
                好了
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
