'use client'

import { useOptimistic, useState, useTransition } from 'react'
import GroupShell from '../../_ui/Group'
import { attempt } from '../../_ui/attempt'
import controls from '../../_ui/controls.module.css'
import { useUndo } from '../../_ui/UndoBar'
import { formatAmount, monthLabel } from '@/lib/ledger/format'
import { applyEdit, type MonthEdit, type MonthGroup, type MonthView } from '@/lib/ledger/monthView'
import {
  addAction,
  closeAction,
  removeAction,
  saveBalanceAction,
  undoAddAction,
  undoBalanceAction,
  undoCloseAction,
  undoRemoveAction,
  unchangedAction,
} from '../actions'
import styles from '../ledger.module.css'
import AddAccount from './AddAccount'
import BalanceRow, { type RowOps } from './BalanceRow'
import Figures from './Figures'

const groupTitle = (g: MonthGroup) => (g.side === 'liability' ? `負債・${g.category}` : g.category)

/** 「這個月」整個畫面。只讀 MonthView；改動先套在畫面上（useOptimistic），Server Action 失敗就自動退回。 */
export default function MonthScreen({ view: saved, top }: { view: MonthView; top: React.ReactNode }) {
  const month = saved.month
  const undo = useUndo()
  const [view, apply] = useOptimistic(saved, applyEdit)
  const [, startTransition] = useTransition()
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

  function close() {
    startTransition(async () => {
      apply({ type: 'close' })
      const res = await attempt(() => closeAction(month))
      if (res.ok) undo.offer('這個月結好了', () => attempt(() => undoCloseAction(month, res.prev)))
      else undo.fail()
    })
  }

  return (
    <div className={styles.page}>
      {top}
      <section className={styles.summary} aria-label="這個月">
        <header className={styles.head}>
          <h1 className={`${styles.month} num`}>{monthLabel(month)}</h1>
          <p className={styles.status}>{view.closed ? '結好了' : '還沒結'}</p>
        </header>
        {!view.empty && <Figures view={view} />}
      </section>

      {view.empty && <p className={`brand ${styles.empty}`}>還沒有帳戶，先加第一個</p>}

      {view.groups.map((g) => {
        const key = `${g.side}-${g.category}`
        return (
          <GroupShell key={key} id={`ledger-${key}`} title={groupTitle(g)} count={formatAmount(g.subtotal)}>
            {g.rows.length > 0 && (
              <ul className={styles.rows}>
                {g.rows.map((r) => (
                  <BalanceRow
                    key={r.accountId}
                    row={r}
                    open={open === `row-${r.accountId}`}
                    onToggle={() => toggle(`row-${r.accountId}`)}
                    onCollapse={() => setOpen(null)}
                    ops={ops}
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
      })}

      {!view.closed && (
        <button type="button" className={`${controls.primaryButton} ${controls.press} ${styles.close}`} onClick={close}>
          結好了
        </button>
      )}
    </div>
  )
}
