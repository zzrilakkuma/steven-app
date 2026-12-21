'use client'

import { useState } from 'react'
import Link from 'next/link'
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser'
import { finishUnlock, startUnlock } from './actions'
import styles from './login.module.css'

export default function LoginForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const unlock = async () => {
    setError(null)
    if (!browserSupportsWebAuthn()) return setError('這個瀏覽器不支援 passkey')
    setPending(true)
    try {
      const start = await startUnlock()
      if (!start.ok) return setError('沒解開，再試一次')
      const response = await startAuthentication({ optionsJSON: start.options })
      // 成功時 finishUnlock 會 redirect；回得來就是失敗
      await finishUnlock(response, next)
      setError('沒解開，再試一次')
    } catch {
      setError('沒解開，再試一次')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className={styles.form}>
      <button className={styles.button} type="button" disabled={pending} onClick={unlock}>
        用 passkey 解鎖
      </button>
      <p id="login-error" className={styles.error} role="alert">
        {error}
      </p>
      <Link className={styles.link} href={`/login/setup?next=${encodeURIComponent(next)}`}>
        這台還沒有 passkey？去設定
      </Link>
      <Link className={styles.link} href={`/login/password?next=${encodeURIComponent(next)}`}>
        passkey 用不了？用密碼登入
      </Link>
    </div>
  )
}
