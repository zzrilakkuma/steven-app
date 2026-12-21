'use client'

import { useEffect, useState } from 'react'
import { currentSubscription, permission, resyncSubscription, subscribe, unsubscribe } from '@/lib/push/client'
import styles from '../settings.module.css'
import Switch from './Switch'
import TestPushRow from './TestPushRow'

type State = 'checking' | 'unsupported' | 'denied' | 'nokey' | 'on' | 'off'

const HINT: Record<State, string> = {
  checking: '打開後，有新物件會通知這台',
  off: '打開後，有新物件會通知這台',
  on: '有新物件會通知這台',
  denied: '通知被關掉了。到 iPhone 設定 → 通知 → steven-app 打開',
  nokey: '通知還沒設定好（缺少金鑰）',
  unsupported: '這台收不到通知：需要 iOS 16.4 以上，並從主畫面打開',
}

/** 這台的通知：開＝訂閱（開著時下面多一列「送一則測試通知」），關＝退訂並刪掉這台的訂閱。權限被拒時停用。 */
export default function PushToggle({ vapidPublicKey }: { vapidPublicKey: string }) {
  const [state, setState] = useState<State>('checking')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const p = permission()
    if (!vapidPublicKey) return setState('nokey')
    if (p === 'unsupported') return setState('unsupported')
    if (p === 'denied') return setState('denied')
    currentSubscription().then(
      (sub) => {
        const on = !!sub && p === 'granted'
        setState(on ? 'on' : 'off')
        // 伺服器可能清掉過這台（410）：顯示「開」的同時把訂閱再存一次
        if (on) void resyncSubscription()
      },
      () => setState('off'),
    )
  }, [vapidPublicKey])

  // subscribe() 裡第一個 await 就是 requestPermission：前面不能有任何 await（iOS 要求在按下的同一個事件裡）
  const change = async (next: boolean) => {
    if (pending) return
    setError(null)
    setPending(true)
    if (next) {
      const r = await subscribe(vapidPublicKey)
      if (r.ok) setState('on')
      else if (r.reason === 'denied') setState('denied')
      else if (r.reason === 'unsupported') setState('unsupported')
      else if (r.reason === 'failed') setError('沒開成，再試一次')
    } else {
      if (await unsubscribe()) setState('off')
      else setError('沒關成，再試一次')
    }
    setPending(false)
  }

  return (
    <>
      <div className={styles.row}>
        <div className={styles.rowText}>
          <p id="push-label" className={styles.label}>
            這台的通知
          </p>
          <p id="push-hint" className={styles.hint} role={error ? 'alert' : undefined}>
            {error ?? HINT[state]}
          </p>
        </div>
        <Switch
          checked={state === 'on'}
          busy={pending}
          disabled={state === 'checking' || state === 'denied' || state === 'nokey' || state === 'unsupported'}
          labelledBy="push-label"
          describedBy="push-hint"
          onChange={change}
        />
      </div>
      {state === 'on' && <TestPushRow />}
    </>
  )
}
