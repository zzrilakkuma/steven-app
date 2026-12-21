'use client'

import { useState } from 'react'
import type { TestPushResult } from '@/app/settings/actions'
import { sendTestToThisDevice } from '@/lib/push/client'
import styles from '../settings.module.css'

type Outcome = 'ok' | Exclude<TestPushResult, { ok: true }>['reason']

const RESULT: Record<Outcome, string> = {
  ok: '送出了，幾秒內會跳出來',
  gone: '這台的訂閱不見了，把通知關掉再打開',
  nokey: '伺服器還沒設定好（缺少金鑰）',
  failed: '沒送出，再試一次',
}

/** 通知開著時才出現：送一則測試通知給這台，結果寫在按鈕下面。 */
export default function TestPushRow() {
  const [pending, setPending] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  const send = async () => {
    if (pending) return
    setPending(true)
    setOutcome(null)
    const r = await sendTestToThisDevice()
    setOutcome(r.ok ? 'ok' : r.reason)
    setPending(false)
  }

  return (
    <button
      type="button"
      className={`${styles.linkRow} ${styles.buttonRow} ${styles.stackRow}`}
      aria-busy={pending || undefined}
      aria-describedby="test-push-result"
      onClick={send}
    >
      <span>{pending ? '送出中…' : '送一則測試通知'}</span>
      <span id="test-push-result" className={styles.hint} role="status">
        {outcome ? RESULT[outcome] : null}
      </span>
    </button>
  )
}
