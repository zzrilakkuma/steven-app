'use client'

import { useOptimistic, useRef, useTransition } from 'react'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
import type { ListingRowView, MarkStatus } from '@/lib/hunt/view'
import { undoAction } from '../actions'
import styles from '../hunt.module.css'
import { callMark, NEXT_STATUS, UNDO_MESSAGE, type MarkKind } from './mark'
import Row from './Row'
import { useCompareSelect } from './CompareBar'

/** 一份清單：符合條件的物件一列一間，順序由伺服器照排序決定。 */
export default function List({ rows: serverRows }: { rows: ListingRowView[] }) {
  const undo = useUndo()
  const compare = useCompareSelect()
  const [, startTransition] = useTransition()
  const [rows, setStatus] = useOptimistic(serverRows, (rows, p: { placeId: number; status: MarkStatus }) =>
    rows.map((r) => (r.placeId === p.placeId ? { ...r, status: p.status } : r)),
  )

  // DOM 順序固定在第一次看到的順序，「沉到最後」交給 CSS order：
  // 節點不搬家，變淡的過場才播得出來（搬動的節點會重設 transition）。
  const firstSeen = useRef(new Map<number, number>())
  for (const r of rows) if (!firstSeen.current.has(r.placeId)) firstSeen.current.set(r.placeId, firstSeen.current.size)
  const stable = [...rows].sort((a, b) => firstSeen.current.get(a.placeId)! - firstSeen.current.get(b.placeId)!)

  function mark(row: ListingRowView, kind: MarkKind) {
    startTransition(async () => {
      setStatus({ placeId: row.placeId, status: NEXT_STATUS[kind] })
      const res = await attempt(() => callMark(kind, row))
      if (!res.ok) return undo.fail() // transition 結束後 useOptimistic 自動還原
      const message = UNDO_MESSAGE[kind]
      if (message) undo.offer(message, () => attempt(() => undoAction(row.placeId, res.prev)))
    })
  }

  return (
    <section className={styles.group} aria-label="物件">
      <ul className={styles.rows}>
        {stable.map((r) => (
          <Row
            key={r.placeId}
            row={r}
            onMark={(kind) => mark(r, kind)}
            select={
              compare
                ? {
                    checked: compare.selected.includes(r.placeId),
                    disabled: compare.full && !compare.selected.includes(r.placeId),
                    onToggle: () => compare.toggle(r.placeId),
                  }
                : undefined
            }
          />
        ))}
      </ul>
    </section>
  )
}
