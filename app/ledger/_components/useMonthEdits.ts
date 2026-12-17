'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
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
import type { RowOps } from './BalanceRow'

/**
 * 一個月的所有改動：先套在畫面上（useOptimistic），Server Action 失敗就自動退回；成功的附復原。
 * 「這個月」整頁和月結流程的每一步共用。
 */
export function useMonthEdits(saved: MonthView) {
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

  return { view, open, toggle, collapse: () => setOpen(null), ops, add, close }
}

export type MonthEdits = ReturnType<typeof useMonthEdits>
