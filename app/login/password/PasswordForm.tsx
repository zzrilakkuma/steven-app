'use client'

import { useState } from 'react'
import Link from 'next/link'
import { passwordLogin } from '../actions'
import styles from '../login.module.css'

export default function PasswordForm({ next }: { next: string }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wrongPassword, setWrongPassword] = useState(false)
  const [pending, setPending] = useState(false)

  const login = async () => {
    setError(null)
    setWrongPassword(false)
    setPending(true)
    try {
      // 成功時 passwordLogin 會 redirect；回得來就是失敗
      const result = await passwordLogin(password, next)
      setWrongPassword(result.reason === 'password')
      setError(result.reason === 'password' ? '密碼不對' : '現在不開放密碼登入')
    } catch {
      setError('沒登入成功，再試一次')
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault()
        void login()
      }}
    >
      <p className={styles.lead}>passkey 用不了的時候，輸入設定密碼也能進去。這台不會存 passkey。</p>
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
        登入
      </button>
      <Link className={styles.link} href={`/login?next=${encodeURIComponent(next)}`}>
        回登入
      </Link>
    </form>
  )
}
