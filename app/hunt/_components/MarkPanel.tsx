'use client'

import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react'
import { NOTE_MAX } from '@/lib/hunt/limits'
import { noteAction, starsAction } from '../actions'
import styles from '../hunt.module.css'
import { attempt } from '../../_ui/attempt'
import { SAVE_FAILED } from '../../_ui/UndoBar'
import { StarIcon } from './icons'

const STARS = [1, 2, 3, 4, 5] as const

/** 收藏後在列下展開：1–5 星（再按同一顆清除）與備註（離開輸入框時存）。 */
export default function MarkPanel({ placeId, stars, note }: { placeId: number; stars: number | null; note: string | null }) {
  const [shownStars, setShownStars] = useOptimistic(stars)
  const [starsFailed, setStarsFailed] = useState(false)
  const [, startTransition] = useTransition()

  const [text, setText] = useState(note ?? '')
  const saved = useRef(note ?? '')
  const [noteFailed, setNoteFailed] = useState(false)
  const [saving, startSaving] = useTransition()
  const field = useRef<HTMLTextAreaElement>(null)

  // 伺服器那邊變了（例如復原），而且沒在打字，就跟著換
  useEffect(() => {
    if (document.activeElement === field.current) return
    saved.current = note ?? ''
    setText(note ?? '')
  }, [note])

  function pickStar(n: number) {
    const next = shownStars === n ? null : n
    startTransition(async () => {
      setShownStars(next)
      const res = await attempt(() => starsAction(placeId, next))
      setStarsFailed(!res.ok)
    })
  }

  function saveNote() {
    const value = text
    if (value.trim() === saved.current.trim() && !noteFailed) return
    startSaving(async () => {
      const res = await attempt(() => noteAction(placeId, value))
      if (res.ok) saved.current = value.trim()
      setNoteFailed(!res.ok) // 失敗時框裡的字保留
    })
  }

  return (
    <div className={styles.panel}>
      <div className={styles.rate}>
        <span className={styles.supporting}>{starsFailed ? SAVE_FAILED : shownStars ? `${shownStars} 顆星` : '看過再打星'}</span>
        <span className={styles.stars} role="group" aria-label="星等">
          {STARS.map((n) => (
            <button
              key={n}
              type="button"
              className={`${styles.iconButton} ${styles.press} ${styles.star}`}
              data-on={shownStars !== null && n <= shownStars ? '' : undefined}
              aria-pressed={shownStars === n}
              aria-label={`${n} 顆星`}
              onClick={() => pickStar(n)}
            >
              <StarIcon />
            </button>
          ))}
        </span>
      </div>
      <textarea
        ref={field}
        className={styles.note}
        value={text}
        maxLength={NOTE_MAX}
        placeholder="備註：採光、噪音、看房時間…"
        aria-label="備註"
        onChange={(e) => setText(e.target.value)}
        onBlur={saveNote}
      />
      {noteFailed && (
        <div className={styles.saveError} role="alert">
          <span className={styles.supporting}>{SAVE_FAILED}</span>
          <button type="button" className={`${styles.textButton} ${styles.press}`} onClick={saveNote} disabled={saving}>
            重試
          </button>
        </div>
      )}
    </div>
  )
}
