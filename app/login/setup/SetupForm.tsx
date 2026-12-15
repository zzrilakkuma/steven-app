'use client'

import { useState } from 'react'
import Link from 'next/link'
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser'
import { finishSetup, startSetup } from '../actions'
import styles from '../login.module.css'

export default function SetupForm({ next }: { next: string }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wrongPassword, setWrongPassword] = useState(false)
  const [pending, setPending] = useState(false)

  const create = async () => {
    setError(null)
    setWrongPassword(false)
    if (!browserSupportsWebAuthn()) return setError('這個瀏覽器不支援 passkey')
    setPending(true)
    try {
      const start = await startSetup(password)
      if (!start.ok) {
        if (start.reason === 'password') setWrongPassword(true)
        return setError(start.reason === 'password' ? '密碼不對' : '現在不開放設定')
      }
      const response = await startRegistration({ optionsJSON: start.options })
      // 成功時 finishSetup 會 redirect；回得來就是失敗
      await finishSetup(response, next)
      setError('沒建成，再試一次')
    } catch {
      setError('沒建成，再試一次')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault()
        void create()
      }}
    >
      <p className={styles.lead}>輸入設定密碼，這台裝置會存一把 passkey，之後用 Face ID 或指紋解鎖。</p>
      <input
        className={styles.field}
        type="password"
        autoComplete="current-password"
        aria-label="設定密碼"
        aria-invalid={wrongPassword ? true : undefined}
        aria-describedby="login-error"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <p id="login-error" className={styles.error} role="alert">
        {error}
      </p>
      <button className={styles.button} type="submit" disabled={pending}>
        建立 passkey
      </button>
      <Link className={styles.link} href={`/login?next=${encodeURIComponent(next)}`}>
        回登入
      </Link>
    </form>
  )
}
