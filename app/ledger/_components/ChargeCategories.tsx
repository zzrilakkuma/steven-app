'use client'

import { useCallback, useId, useRef, useState, useTransition } from 'react'
import GroupShell from '../../_ui/Group'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
import { keepOrder, type ChargeCategory, type ShopLine } from '@/lib/ledger/chargesView'
import { setMerchantCategoryAction } from '../charges/actions'
import styles from '../charges.module.css'
import CategoryRow, { type Open } from './CategoryRow'
import CategorySheet, { type Sheet } from './CategorySheet'

/** 「花在哪」：一次打開一類看店家；「改」把類別的抽屜叫出來。換月份時呼叫端換 key，狀態就歸零。 */
export default function ChargeCategories({ categories, choices }: { categories: ChargeCategory[]; choices: string[] }) {
  const id = useId()
  const undo = useUndo()
  const [, startTransition] = useTransition()
  const [open, setOpen] = useState<Open>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const opener = useRef<HTMLButtonElement>(null)

  // 改完類別不換位置（手指下的列不會跑掉），被搬空的也留著；下次打開這一頁才照新的金額排
  const names = categories.map((c) => c.category)
  const [order, setOrder] = useState(names)
  const kept = keepOrder(order, names)
  if (kept.length !== order.length) setOrder(kept)
  const rows = kept.map((name) => categories.find((c) => c.category === name) ?? { category: name, amount: 0, share: 0, count: 0, shops: [], unnamed: null })
  const longest = Math.max(0, ...rows.map((c) => c.amount))

  function edit(shop: ShopLine, from: string, button: HTMLButtonElement) {
    opener.current = button
    setSheet({ shop, from, shown: true })
  }

  const close = useCallback(() => {
    setSheet((s) => s && { ...s, shown: false })
    opener.current?.focus({ preventScroll: true })
  }, [])

  /** null 是改回照銀行分的。抽屜先收，畫面等 Server Action 重新整理。 */
  function choose(category: string | null) {
    if (!sheet) return
    const { shop, from } = sheet
    close()
    // 銀行把這家店分在好幾類時，選「現在」這一類是把其他類的也收過來
    if (category === from && !shop.spread) return
    const moved = shop.moves > shop.count ? `${shop.name} 的 ${shop.moves} 筆` : `${shop.name} `
    const message = category === null ? `${shop.name} 改回照銀行分的` : `${moved}改到「${category}」`
    startTransition(async () => {
      const res = await attempt(() => setMerchantCategoryAction(shop.key, category))
      if (res.ok) undo.offer(message, () => setMerchantCategoryAction(shop.key, res.prev))
      else undo.fail()
    })
  }

  return (
    <>
      <GroupShell id="charges-categories" title="花在哪" count={`${categories.length} 類`}>
        <ul className={styles.rows}>
          {rows.map((c, i) => (
            <CategoryRow
              key={c.category}
              panelId={`${id}-${i}`}
              category={c}
              longest={longest}
              open={open?.category === c.category ? open : null}
              onOpen={setOpen}
              onEdit={edit}
            />
          ))}
        </ul>
      </GroupShell>
      <CategorySheet sheet={sheet} choices={choices} onChoose={choose} onClose={close} />
    </>
  )
}
