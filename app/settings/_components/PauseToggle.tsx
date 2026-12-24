'use client'

import { useState, useTransition } from 'react'
import { pauseAction } from '../actions'
import styles from '../settings.module.css'
import Switch from './Switch'

/** 先切過去（原則 3），沒存到就切回來並說一聲。 */
export default function PauseToggle({ initial }: { initial: boolean }) {
  const [paused, setPaused] = useState(initial)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  // 存的時候不停用開關（停用會變淡，看起來像沒切成）；只是先不接受下一次
  const change = (next: boolean) => {
    if (pending) return
    setPaused(next)
    setFailed(false)
    startTransition(async () => {
      const ok = await pauseAction(next).then((r) => r.ok, () => false)
      if (!ok) {
        setPaused(!next)
        setFailed(true)
      }
    })
  }

  return (
    <div className={styles.row}>
      <div className={styles.rowText}>
        <p id="pause-label" className={styles.label}>
          暫停找房
        </p>
        <p id="pause-hint" className={styles.hint} role={failed ? 'alert' : undefined}>
          {failed ? '沒存到，再試一次' : '暫停時不抓 591，也不會有新物件通知'}
        </p>
      </div>
      <Switch checked={paused} busy={pending} labelledBy="pause-label" describedBy="pause-hint" onChange={change} />
    </div>
  )
}
