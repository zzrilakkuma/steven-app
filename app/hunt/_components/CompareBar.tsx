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

/** placeIds：目前畫面上收藏的 place。被取消收藏而消失的列，勾選跟著失效。 */
export function CompareProvider({ placeIds, children }: { placeIds: number[]; children: React.ReactNode }) {
  const [picked, setPicked] = useState<number[]>([])
  const shown = new Set(placeIds)
  const selected = picked.filter((id) => shown.has(id))

  const api: Select = {
    selected,
    full: selected.length >= COMPARE_MAX,
    toggle: (id) =>
      setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : selected.length < COMPARE_MAX ? [...selected, id] : selected),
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
      <div className={styles.bar} data-open={open ? '' : undefined} inert={!open}>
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
