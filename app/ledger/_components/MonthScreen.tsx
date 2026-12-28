'use client'

import { useSearchParams } from 'next/navigation'
import { useOptimistic, useState, useTransition } from 'react'
import GroupShell from '../../_ui/Group'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
import { closedOnLabel, formatAmount, monthLabel } from '@/lib/ledger/format'
import { taipeiDate } from '@/lib/time'
import { applyEdit, loanRise, type MonthEdit, type MonthGroup, type MonthView } from '@/lib/ledger/monthView'
import type { PayoffView } from '@/lib/ledger/payoffView'
import type { SpendingView } from '@/lib/ledger/spendingView'
import { parseStep, sideSummary, type MonthStep } from '@/lib/ledger/steps'
import {
  addAction,
  closeAction,
  removeAction,
  saveAccountDetailsAction,
  saveBalanceAction,
  undoAccountDetailsAction,
  undoAddAction,
  undoBalanceAction,
  undoCloseAction,
  undoRemoveAction,
  unchangedAction,
} from '../actions'
import styles from '../ledger.module.css'
import steps from '../monthSteps.module.css'
import AddAccount from './AddAccount'
import BalanceRow, { type RowOps } from './BalanceRow'
import LoanPayoff from './LoanPayoff'
import PayoffPeek from './PayoffPeek'
import SidePanel from './SidePanel'
import SpendingChart from './SpendingChart'
import StepBar from './StepBar'
import StepNav from './StepNav'
import Summary from './Summary'

/** 「這個月」整個畫面。只讀 MonthView；改動先套在畫面上（useOptimistic），Server Action 失敗就自動退回。 */
export default function MonthScreen({
  view: saved,
  payoff,
  spending,
  top,
}: {
  view: MonthView
  payoff: PayoffView | null
  spending: SpendingView
  top: React.ReactNode
}) {
  const month = saved.month
  const undo = useUndo()
  const [view, apply] = useOptimistic(saved, applyEdit)
  const [, startTransition] = useTransition()
  // 目前在第幾步記在網址上（?step=）：上一頁回到上一步。換步驟只改網址，不回伺服器，所以是即時的。
  const step = parseStep(useSearchParams().get('step'))
  // 一次只展開一列（或一個「加一個」表單）
  const [open, setOpen] = useState<string | null>(null)
  const toggle = (key: string) => setOpen((cur) => (cur === key ? null : key))

  // 每個動作包成 Promise<boolean>：列自己決定失敗時怎麼顯示（輸入框的字要留著）
  function perform(edit: MonthEdit | null, run: () => Promise<boolean>): Promise<boolean> {
    return new Promise((resolve) => {
      startTransition(async () => {
        if (edit) apply(edit)
        resolve(await run())
      })
    })
  }

  const ops: RowOps = {
    save: (accountId, amount, note) =>
      perform({ type: 'amount', accountId, amount, note }, async () => {
        const res = await attempt(() => saveBalanceAction(month, accountId, amount, note))
        if (res.ok) undo.offer('已改金額', () => attempt(() => undoBalanceAction(month, accountId, res.prev)))
        return res.ok
      }),
    unchanged: (accountId) =>
      perform({ type: 'unchanged', accountId }, async () => {
        const res = await attempt(() => unchangedAction(month, accountId)) // 沒變：不出復原小條
        if (!res.ok) undo.fail()
        return res.ok
      }),
    details: (accountId, details) =>
      perform({ type: 'details', accountId, ...details }, async () => {
        const res = await attempt(() => saveAccountDetailsAction(accountId, details))
        if (res.ok) undo.offer('已改帳戶資料', () => attempt(() => undoAccountDetailsAction(accountId, res.prev)))
        return res.ok
      }),
    remove: (accountId) =>
      perform({ type: 'remove', accountId }, async () => {
        const res = await attempt(() => removeAction(month, accountId))
        if (res.ok) undo.offer('已從這個月拿掉', () => attempt(() => undoRemoveAction(month, accountId, res.prev)))
        else undo.fail()
        return res.ok
      }),
  }

  function add(g: MonthGroup, name: string, amount: number): Promise<boolean> {
    return perform(null, async () => {
      const res = await attempt(() => addAction(month, g.side, g.category, name, amount))
      if (res.ok) {
        undo.offer(`已加入「${name}」`, () => attempt(() => undoAddAction(month, res.accountId, res.prev)))
        setOpen(null)
      }
      return res.ok
    })
  }

  function goStep(next: MonthStep) {
    const params = new URLSearchParams(window.location.search)
    params.set('step', next)
    window.history.pushState(null, '', `?${params}`)
    setOpen(null)
    window.scrollTo(0, 0)
  }

  function close() {
    startTransition(async () => {
      apply({ type: 'close', on: taipeiDate(new Date()) })
      const res = await attempt(() => closeAction(month))
      if (res.ok) undo.offer('這個月結好了', () => attempt(() => undoCloseAction(month, res.prev)))
      else undo.fail()
    })
  }

  function renderGroup(g: MonthGroup) {
    const key = `${g.side}-${g.category}`
    // 負債夾裡的組不再重複「負債・」
    return (
      <GroupShell key={key} id={`ledger-${key}`} title={g.category} count={formatAmount(g.subtotal)} className={steps.inner}>
        {g.rows.length > 0 && (
          <ul className={styles.rows}>
            {g.rows.map((r) => (
              <BalanceRow
                key={r.accountId}
                row={r}
                open={open === `row-${r.accountId}`}
                onToggle={() => toggle(`row-${r.accountId}`)}
                termsOpen={open === `terms-${r.accountId}`}
                onOpenTerms={() => setOpen(`terms-${r.accountId}`)}
                onCollapse={() => setOpen(null)}
                ops={ops}
                loan={g.side === 'liability'}
                rise={loanRise(view, g, r)}
              />
            ))}
          </ul>
        )}
        <AddAccount
          open={open === `add-${key}`}
          onToggle={() => toggle(`add-${key}`)}
          takenNames={view.groups.filter((x) => x.side === g.side).flatMap((x) => x.rows.map((r) => r.name))}
          onAdd={(name, amount) => add(g, name, amount)}
        />
      </GroupShell>
    )
  }

  const panel = (side: 'asset' | 'liability') => (
    <SidePanel summary={sideSummary(view, side)} showCarried={!view.closed}>
      {view.groups.filter((g) => g.side === side).map(renderGroup)}
    </SidePanel>
  )

  const emptyLine = <p className={`brand ${styles.empty}`}>還沒有帳戶，先加第一個</p>
  const carried = sideSummary(view, 'asset').carried + sideSummary(view, 'liability').carried
  const stepped = !view.closed

  return (
    <div className={stepped ? `${styles.page} ${steps.pageStepped}` : styles.page}>
      {top}
      <section className={styles.summary} aria-label="這個月">
        <header className={styles.head}>
          <h1 className={`${styles.month} num`}>{monthLabel(month)}</h1>
          <p className={styles.status}>{view.closedOn ? `${closedOnLabel(view.closedOn)} 結好了` : '還沒結'}</p>
        </header>
        {stepped ? <StepNav current={step} onSelect={goStep} /> : !view.empty && <Summary view={view} inCard jump />}
        {stepped && payoff && <PayoffPeek total={payoff.total} />}
      </section>

      {stepped ? (
        <>
          {step === 'assets' && (
            <>
              {view.empty && emptyLine}
              {panel('asset')}
            </>
          )}
          {step === 'liabilities' && (
            <>
              {view.empty && emptyLine}
              {panel('liability')}
            </>
          )}
          {step === 'review' &&
            (view.empty ? (
              emptyLine
            ) : (
              <>
                <div className={steps.card}>
                  <Summary view={view} />
                </div>
                <div className={steps.card}>
                  <p className={steps.note}>
                    {carried > 0 ? (
                      <>
                        還有 {carried} 個帳戶沿用上月的金額，會照沿用的算。要改的話回{' '}
                        <button type="button" className={steps.noteLink} onClick={() => goStep('assets')}>
                          資產
                        </button>{' '}
                        或{' '}
                        <button type="button" className={steps.noteLink} onClick={() => goStep('liabilities')}>
                          負債
                        </button>
                        。
                      </>
                    ) : (
                      '每個帳戶都看過了。'
                    )}
                  </p>
                </div>
              </>
            ))}
          {step === 'review' && <SpendingChart view={spending} />}
          <StepBar step={step} onGo={goStep} onClose={close} />
        </>
      ) : (
        <>
          {payoff && <LoanPayoff view={payoff} />}
          <SpendingChart view={spending} />
          {view.empty && emptyLine}
          {panel('asset')}
          {panel('liability')}
        </>
      )}
    </div>
  )
}
