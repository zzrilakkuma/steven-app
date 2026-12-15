'use client'

import { useOptimistic, useRef, useTransition } from 'react'
import type { HuntGroup } from '@/lib/hunt/board'
import type { ListingRowView, MarkStatus } from '@/lib/hunt/view'
import { dismissAction, favoriteAction, undoAction, unfavoriteAction, type MarkResult } from '../actions'
import styles from '../hunt.module.css'
import { attempt } from './attempt'
import Row, { type MarkKind } from './Row'
import { useUndo } from './UndoBar'

const NEXT_STATUS: Record<MarkKind, MarkStatus> = {
  favorite: 'favorite',
  unfavorite: 'none',
  dismiss: 'dismissed',
  restore: 'none',
}

// 只有這兩種會出現「復原」小條（原則 3）
const UNDO_MESSAGE: Partial<Record<MarkKind, string>> = {
  unfavorite: '已取消收藏',
  dismiss: '已移到組底',
}

function call(kind: MarkKind, row: ListingRowView): Promise<MarkResult> {
  switch (kind) {
    case 'favorite':
      return favoriteAction(row.placeId)
    case 'unfavorite':
      return unfavoriteAction(row.placeId)
    case 'dismiss':
      return dismissAction(row.placeId)
    case 'restore':
      return undoAction(row.placeId, { status: 'none', stars: row.stars, note: row.note })
  }
}


function countText(g: HuntGroup): string {
  return g.favoriteCount > 0 ? `${g.newCount} 間新的・${g.favoriteCount} 間收藏` : `${g.newCount} 間新的`
}

export default function Group({ group }: { group: HuntGroup }) {
  const undo = useUndo()
  const [, startTransition] = useTransition()
  const [rows, setStatus] = useOptimistic(group.rows, (rows, p: { placeId: number; status: MarkStatus }) =>
    rows.map((r) => (r.placeId === p.placeId ? { ...r, status: p.status } : r)),
  )

  // DOM 順序固定在第一次看到的順序，「沉到組底」交給 CSS order：
  // 節點不搬家，變淡的過場才播得出來（搬動的節點會重設 transition）。
  const firstSeen = useRef(new Map<number, number>())
  for (const r of rows) if (!firstSeen.current.has(r.placeId)) firstSeen.current.set(r.placeId, firstSeen.current.size)
  const stable = [...rows].sort((a, b) => firstSeen.current.get(a.placeId)! - firstSeen.current.get(b.placeId)!)

  function mark(row: ListingRowView, kind: MarkKind) {
    startTransition(async () => {
      setStatus({ placeId: row.placeId, status: NEXT_STATUS[kind] })
      const res = await attempt(() => call(kind, row))
      if (!res.ok) return undo.fail() // transition 結束後 useOptimistic 自動還原
      const message = UNDO_MESSAGE[kind]
      if (message) undo.offer(message, row.placeId, res.prev)
    })
  }

  const headingId = `group-${group.sectionId}`
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.groupHead}>
        {group.name}
        <span className={styles.groupCount}>{countText(group)}</span>
      </h2>
      {rows.length > 0 && (
        <ul className={styles.rows}>
          {stable.map((r) => (
            <Row key={r.placeId} row={r} onMark={(kind) => mark(r, kind)} />
          ))}
        </ul>
      )}
    </section>
  )
}
