'use client'

import Link from 'next/link'
import { createContext, useContext, useState } from 'react'
import { COMPARE_MAX, COMPARE_MIN } from '@/lib/hunt/limits'
import hunt from '../hunt.module.css'
import styles from './compareBar.module.css'

type Select = { selected: number[]; full: boolean; toggle: (placeId: number) => void }
const SelectContext = createContext<Select | null>(null)

/** 收藏分頁才包這個；其他分頁沒有 provider，列上就不會出現勾選框。 */
export const useCompareSelect = () => useContext(SelectContext)

/** 勾選存在網址 ?pick=a,b,c：從比較頁返回或重新整理都還在（用 replaceState，不多一筆歷史）。 */
function writePick(ids: number[]) {
  try {
    const url = new URL(window.location.href)
    if (ids.length > 0) url.searchParams.set('pick', ids.join(','))
    else url.searchParams.delete('pick')
    window.history.replaceState(null, '', url) // null：讓 Next 知道網址變了
  } catch {
    // 網址寫不進去只是少了「返回保留勾選」，不影響勾選本身
  }
}

/** placeIds：目前畫面上收藏的 place。被取消收藏而消失的列，勾選跟著失效。initial：網址上的 pick（已過濾）。 */
export function CompareProvider({
  placeIds,
  initial,
  children,
}: {
  placeIds: number[]
  initial: number[]
  children: React.ReactNode
}) {
  const [picked, setPicked] = useState<number[]>(initial)
  const shown = new Set(placeIds)
  const selected = picked.filter((id) => shown.has(id))

  const api: Select = {
    selected,
    full: selected.length >= COMPARE_MAX,
    toggle: (id) => {
      const next = selected.includes(id)
        ? selected.filter((x) => x !== id)
        : selected.length < COMPARE_MAX
          ? [...selected, id]
          : selected
      setPicked(next)
      writePick(next)
    },
  }
  return (
    <SelectContext.Provider value={api}>
      {children}
      <CompareBar selected={selected} />
    </SelectContext.Provider>
  )
}

function CompareBar({ selected }: { selected: number[] }) {
  const open = selected.length >= COMPARE_MIN
  // 收起的動畫播放期間，字還是原來的數字（不跳成「比較 1 間」）
  const [count, setCount] = useState(selected.length)
  if (open && count !== selected.length) setCount(selected.length)

  return (
    <div className={styles.wrap}>
      <div className={styles.bar} data-open={open ? '' : undefined} data-compare-open={open ? '' : undefined} inert={!open}>
        <Link
          href={`/hunt/compare?places=${selected.join(',')}`}
          prefetch={false}
          className={`${styles.button} ${hunt.press}`}
        >
          比較 {count} 間
        </Link>
      </div>
    </div>
  )
}
