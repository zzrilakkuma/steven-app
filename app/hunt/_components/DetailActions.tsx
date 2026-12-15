'use client'

import { useOptimistic, useTransition } from 'react'
import type { MarkStatus } from '@/lib/hunt/view'
import styles from '../hunt.module.css'
import { attempt } from '../../_ui/attempt'
import { useUndo } from '../../_ui/UndoBar'
import { undoAction } from '../actions'
import detail from '../l/[id]/detail.module.css'
import { HeartIcon } from './icons'
import { callMark, NEXT_STATUS, UNDO_MESSAGE, type MarkKind } from './mark'

type Props = { placeId: number; status: MarkStatus; stars: number | null; note: string | null }

/** 詳細頁的收藏與不要：邏輯與小報的列共用（mark.ts），失敗與復原小條也一樣。 */
export default function DetailActions({ placeId, status, stars, note }: Props) {
  const undo = useUndo()
  const [, startTransition] = useTransition()
  const [shown, setShown] = useOptimistic(status)
  const favorite = shown === 'favorite'
  const dismissed = shown === 'dismissed'

  function mark(kind: MarkKind) {
    startTransition(async () => {
      setShown(NEXT_STATUS[kind])
      const res = await attempt(() => callMark(kind, { placeId, stars, note }))
      if (!res.ok) return undo.fail()
      const message = UNDO_MESSAGE[kind]
      if (message) undo.offer(message, () => attempt(() => undoAction(placeId, res.prev)))
    })
  }

  return (
    <div className={detail.actions}>
      <button
        type="button"
        className={`${detail.pill} ${detail.pillFilled} ${styles.press}`}
        aria-pressed={favorite}
        onClick={() => mark(favorite ? 'unfavorite' : 'favorite')}
      >
        <HeartIcon className={`${styles.heart} ${detail.pillIcon}`} />
        {favorite ? '已收藏' : '收藏'}
      </button>
      <button
        type="button"
        className={`${detail.pill} ${detail.pillOutlined} ${styles.press}`}
        onClick={() => mark(dismissed ? 'restore' : 'dismiss')}
      >
        {dismissed ? '復原' : '不要'}
      </button>
    </div>
  )
}
