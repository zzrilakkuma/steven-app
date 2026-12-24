'use client'

import { useOptimistic, useTransition } from 'react'
import type { ListingRowView, MarkStatus } from '@/lib/hunt/view'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
import { undoAction } from '../actions'
import { callMark, NEXT_STATUS, UNDO_MESSAGE, type MarkKind } from './mark'

/** 收藏與不要：畫面先換，再存；沒存到就還原，存好了附「復原」。清單和地圖共用。 */
export function useMarkRows(serverRows: ListingRowView[]) {
  const undo = useUndo()
  const [, startTransition] = useTransition()
  const [rows, setStatus] = useOptimistic(serverRows, (rows, p: { placeId: number; status: MarkStatus }) =>
    rows.map((r) => (r.placeId === p.placeId ? { ...r, status: p.status } : r)),
  )

  function mark(row: ListingRowView, kind: MarkKind, messages = UNDO_MESSAGE) {
    startTransition(async () => {
      setStatus({ placeId: row.placeId, status: NEXT_STATUS[kind] })
      const res = await attempt(() => callMark(kind, row))
      if (!res.ok) return undo.fail() // transition 結束後 useOptimistic 自動還原
      const message = messages[kind]
      if (message) undo.offer(message, () => attempt(() => undoAction(row.placeId, res.prev)))
    })
  }

  return { rows, mark }
}
