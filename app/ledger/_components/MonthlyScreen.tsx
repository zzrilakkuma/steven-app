'use client'

import { useOptimistic, useState, useTransition } from 'react'
import GroupShell from '../../_ui/Group'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
import { formatAmount, monthLabel } from '@/lib/ledger/format'
import { applyRecurringEdit, buildRecurringView, type RecurringEdit, type RecurringRow } from '@/lib/ledger/recurringView'
import {
  addRecurringAction,
  changeAmountAction,
  changePayFromAction,
  resumeAction,
  stopAction,
  undoAddRecurringAction,
  undoAmountAction,
  undoEndAction,
  undoPayFromAction,
} from '../(tabs)/monthly/actions'
import styles from '../ledger.module.css'
import AddAccount from './AddAccount'
import RecurringRowItem, { type RecurringOps } from './RecurringRowItem'

const PAY_FROM_LIST = 'recurring-pay-from'

/** 「固定支出」整個畫面。改動先套在畫面上（useOptimistic），Server Action 失敗就自動退回。 */
export default function MonthlyScreen({ rows: saved, month, top }: { rows: RecurringRow[]; month: string; top: React.ReactNode }) {
  const undo = useUndo()
  const [rows, apply] = useOptimistic(saved, applyRecurringEdit)
  const [, startTransition] = useTransition()
  const view = buildRecurringView(rows, month)
  // 一次只展開一列（或一個「加一個」表單）
  const [open, setOpen] = useState<string | null>(null)
  const toggle = (key: string) => setOpen((cur) => (cur === key ? null : key))

  // 每個動作包成 Promise<boolean>：列自己決定失敗時怎麼顯示（輸入框的字要留著）
  function perform(edit: RecurringEdit, run: () => Promise<boolean>): Promise<boolean> {
    return new Promise((resolve) => {
      startTransition(async () => {
        apply(edit)
        resolve(await run())
      })
    })
  }

  const ops: RecurringOps = {
    amount: (row, amount) =>
      perform({ type: 'amount', id: row.id, amount }, async () => {
        const res = await attempt(() => changeAmountAction(row.id, amount))
        if (res.ok) undo.offer('已改金額', () => attempt(() => undoAmountAction(row.id, res.prev)))
        return res.ok
      }),
    payFrom: (row, payFrom) =>
      perform({ type: 'payFrom', id: row.id, payFrom }, async () => {
        const res = await attempt(() => changePayFromAction(row.id, payFrom))
        if (res.ok) undo.offer('已改扣款帳戶', () => attempt(() => undoPayFromAction(row.id, res.prev)))
        return res.ok
      }),
    stop: (row) =>
      perform({ type: 'end', id: row.id, endMonth: month }, async () => {
        const res = await attempt(() => stopAction(row.id))
        if (res.ok) undo.offer('已設成不付了', () => attempt(() => undoEndAction(row.id, res.prev)))
        else undo.fail()
        return res.ok
      }),
    resume: (row) =>
      perform({ type: 'end', id: row.id, endMonth: null }, async () => {
        const res = await attempt(() => resumeAction(row.id))
        if (res.ok) undo.offer('已改回還要付', () => attempt(() => undoEndAction(row.id, res.prev)))
        else undo.fail()
        return res.ok
      }),
  }

  function add(category: string, name: string, amount: number, payFrom: string): Promise<boolean> {
    const row: RecurringRow = {
      id: -Date.now(), // 還沒有真的 id：伺服器存好、畫面重新整理之後換掉
      name,
      category,
      amount,
      payFrom: payFrom || null,
      accountId: null,
      accountName: null,
      startMonth: month,
      endMonth: null,
    }
    return perform({ type: 'add', row }, async () => {
      const res = await attempt(() => addRecurringAction(category, name, amount, payFrom || null))
      if (res.ok) {
        undo.offer(`已加入「${name}」`, () => attempt(() => undoAddRecurringAction(res.id)))
        setOpen(null)
      }
      return res.ok
    })
  }

  // 這個月已經有的名稱（包含這個月才結束的）：(名稱, 開始月份) 不能重複，同名的不能再加
  const takenThisMonth = rows.filter((r) => r.startMonth === month).map((r) => r.name)
  const payFromOptions = [...new Set(rows.map((r) => r.payFrom).filter((p): p is string => !!p))]

  return (
    <div className={styles.page}>
      {top}
      <section className={styles.summary} aria-label="每月固定支出">
        <header className={styles.head}>
          <h1 className={styles.month}>
            每月共 <span className="num">{formatAmount(view.total)}</span>
          </h1>
        </header>
      </section>

      {view.empty && <p className={`brand ${styles.emptyPanel}`}>還沒有固定支出，加第一筆</p>}

      <datalist id={PAY_FROM_LIST}>
        {payFromOptions.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {view.groups.map((g) => (
        <GroupShell key={g.category} id={`recurring-${g.category}`} title={g.category} count={formatAmount(g.subtotal)}>
          {g.rows.length > 0 && (
            <ul className={styles.rows}>
              {g.rows.map((r) => {
                const key = `row-${g.category}-${r.name}`
                return (
                  <RecurringRowItem
                    key={`${g.category}-${r.name}`}
                    row={r}
                    month={month}
                    payFromListId={PAY_FROM_LIST}
                    open={open === key}
                    onToggle={() => toggle(key)}
                    onCollapse={() => setOpen(null)}
                    ops={ops}
                  />
                )
              })}
            </ul>
          )}
          <AddAccount
            open={open === `add-${g.category}`}
            onToggle={() => toggle(`add-${g.category}`)}
            takenNames={takenThisMonth}
            extra={{ label: '扣款帳戶', listId: PAY_FROM_LIST }}
            onAdd={(name, amount, payFrom) => add(g.category, name, amount, payFrom)}
          />
        </GroupShell>
      ))}

      {view.ended.length > 0 && (
        <GroupShell id="recurring-ended" title="已結束" count={`${view.ended.length} 項`}>
          <ul className={`${styles.rows} ${styles.ended}`}>
            {view.ended.map((r) => (
              <li key={r.id} className={`${styles.row} ${styles.endedRow}`}>
                <span className={styles.rowMain}>
                  <span className={styles.name}>{r.name}</span>
                  <span className={styles.sub}>{[r.payFrom, `到 ${monthLabel(r.endMonth!)}`].filter(Boolean).join('・')}</span>
                </span>
                <span className={`${styles.amount} num`}>{formatAmount(r.amount)}</span>
              </li>
            ))}
          </ul>
        </GroupShell>
      )}
    </div>
  )
}
