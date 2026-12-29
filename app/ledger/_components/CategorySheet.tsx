'use client'

import { useEffect, useId, useRef, useState } from 'react'
import controls from '../../_ui/controls.module.css'
import { CloseIcon } from '../../hunt/_components/icons'
import type { ShopLine } from '@/lib/ledger/chargesView'
import { CATEGORY_MAX } from '@/lib/ledger/limits'
import styles from '../categorySheet.module.css'

/** 抽屜滑下去的時候內容還在，所以「哪一家」和「開著沒有」分開記。`from` 是從哪一類打開的。 */
export type Sheet = { shop: ShopLine; from: string; shown: boolean } | null

type Props = {
  sheet: Sheet
  choices: string[]
  /** null 是改回照銀行分的 */
  onChoose: (category: string | null) => void
  onClose: () => void
}

/** 選一家店算在哪一類：從畫面下緣滑上來。一直掛在畫面上，沒開的時候 inert。 */
export default function CategorySheet({ sheet, choices, onChoose, onClose }: Props) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const shown = sheet?.shown ?? false

  const [text, setText] = useState('')
  const [wasShown, setWasShown] = useState(shown)
  if (shown !== wasShown) {
    setWasShown(shown)
    if (shown) setText('')
  }

  useEffect(() => {
    if (!shown) return
    ref.current?.scrollTo(0, 0)
    ref.current?.focus({ preventScroll: true })
  }, [shown])

  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, onClose])

  const typed = text.trim()

  return (
    <>
      <div className={styles.scrim} data-open={shown ? '' : undefined} data-scrim="" aria-hidden="true" onClick={onClose} />
      <div ref={ref} className={styles.sheet} data-open={shown ? '' : undefined} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} tabIndex={-1} inert={!shown}>
        {sheet && (
          <>
            <div className={styles.head}>
              <h2 id={`${id}-title`} className={styles.title}>
                {sheet.shop.name}
              </h2>
              <button type="button" className={`${controls.iconButton} ${controls.press}`} aria-label="關閉" onClick={onClose}>
                <CloseIcon />
              </button>
            </div>
            <p className={styles.note}>{sheet.shop.spread ?? '改一次，這家店以前和以後的刷卡都照這樣分'}</p>
            <ul className={styles.choices}>
              <li>
                <button type="button" className={`${styles.choice} ${styles.current} ${controls.press}`} aria-current="true" onClick={() => onChoose(sheet.from)}>
                  {sheet.from}
                  <span className={styles.now}>現在</span>
                </button>
              </li>
              {sheet.shop.changed && (
                <li>
                  <button type="button" className={`${styles.choice} ${controls.press}`} onClick={() => onChoose(null)}>
                    {sheet.shop.bankLabel}
                  </button>
                </li>
              )}
              <li>
                <form
                  className={styles.form}
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (typed) onChoose(typed)
                  }}
                >
                  <label htmlFor={`${id}-new`} className={styles.label}>
                    取一個新類別
                  </label>
                  <span className={styles.entry}>
                    <input
                      id={`${id}-new`}
                      className={styles.input}
                      value={text}
                      placeholder="例如：訂閱"
                      maxLength={CATEGORY_MAX}
                      enterKeyHint="done"
                      autoComplete="off"
                      onChange={(e) => setText(e.target.value)}
                    />
                    <button type="submit" className={styles.use} disabled={!typed}>
                      用這個
                    </button>
                  </span>
                </form>
              </li>
              {choices
                // 改過的店：銀行那一類已經寫在「照銀行分的（…）」裡，不再列一次
                .filter((c) => c !== sheet.from && !(sheet.shop.changed && c === sheet.shop.bankCategory))
                .map((c) => (
                  <li key={c}>
                    <button type="button" className={`${styles.choice} ${controls.press}`} onClick={() => onChoose(c)}>
                      {c}
                    </button>
                  </li>
                ))}
            </ul>
          </>
        )}
      </div>
    </>
  )
}
