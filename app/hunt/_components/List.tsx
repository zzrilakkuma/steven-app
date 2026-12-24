'use client'

import { useRef } from 'react'
import type { ListingRowView } from '@/lib/hunt/view'
import styles from '../hunt.module.css'
import Row from './Row'
import { useCompareSelect } from './CompareBar'
import { useMarkRows } from './useMarkRows'

/** 一份清單：符合條件的物件一列一間，順序由伺服器照排序決定。 */
export default function List({ rows: serverRows }: { rows: ListingRowView[] }) {
  const compare = useCompareSelect()
  const { rows, mark } = useMarkRows(serverRows)

  // DOM 順序固定在第一次看到的順序，「沉到最後」交給 CSS order：
  // 節點不搬家，變淡的過場才播得出來（搬動的節點會重設 transition）。
  const firstSeen = useRef(new Map<number, number>())
  for (const r of rows) if (!firstSeen.current.has(r.placeId)) firstSeen.current.set(r.placeId, firstSeen.current.size)
  const stable = [...rows].sort((a, b) => firstSeen.current.get(a.placeId)! - firstSeen.current.get(b.placeId)!)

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
