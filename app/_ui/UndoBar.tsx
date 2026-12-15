'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { attempt } from './attempt'
import styles from './undoBar.module.css'

const SHOW_MS = 5000 // 原則 3：復原小條顯示 5 秒
export const SAVE_FAILED = '沒存到，再試一次'

/** 復原就是再呼叫一次 Server Action；呼叫端把它包成這個函式。 */
type UndoRun = () => Promise<{ ok: boolean }>
type Bar = { id: number; message: string; undo: UndoRun | null }
type UndoApi = {
  /** 動作成功之後：顯示訊息＋「復原」。 */
  offer: (message: string, undo: UndoRun) => void
  /** 動作沒存到：只顯示訊息。 */
  fail: () => void
}

const UndoContext = createContext<UndoApi | null>(null)

export function useUndo(): UndoApi {
  const api = useContext(UndoContext)
  if (!api) throw new Error('useUndo must be inside <UndoProvider>')
  return api
}

export function UndoProvider({ children }: { children: React.ReactNode }) {
  const [bar, setBar] = useState<Bar | null>(null)
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const seq = useRef(0)

  const show = useCallback((message: string, undo: Bar['undo']) => {
    seq.current += 1
    setBar({ id: seq.current, message, undo })
    setOpen(true)
  }, [])

  const api = useMemo<UndoApi>(
    () => ({
      offer: (message, undo) => show(message, undo),
      fail: () => show(SAVE_FAILED, null),
    }),
    [show],
  )

  useEffect(() => {
    if (!bar) return
    const t = window.setTimeout(() => setOpen(false), SHOW_MS)
    return () => window.clearTimeout(t)
  }, [bar])

  function undo() {
    const run = bar?.undo
    if (!run) return
    setOpen(false)
    startTransition(async () => {
      const res = await attempt(run)
      if (!res.ok) show(SAVE_FAILED, run)
    })
  }

  return (
    <UndoContext.Provider value={api}>
      {children}
      <div className={styles.undoWrap}>
        <div className={styles.undoBar} data-open={open ? '' : undefined} role="status" aria-live="polite">
          <span>{bar?.message}</span>
          {bar?.undo && (
            <button
              type="button"
              className={styles.undoAction}
              onClick={undo}
              disabled={pending || !open}
              tabIndex={open ? 0 : -1}
            >
              復原
            </button>
          )}
        </div>
      </div>
    </UndoContext.Provider>
  )
}
