'use client'

import { useActionState, useState } from 'react'
import { login, type LoginState } from './actions'
import styles from './login.module.css'

export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null })
  // 受控欄位：密碼不對時 React 會重設表單，這裡把輸入留著
  const [password, setPassword] = useState('')

  return (
    <form action={action} className={styles.form}>
      <input type="hidden" name="next" value={next} />
      <input
        className={styles.field}
        type="password"
        name="password"
        autoComplete="current-password"
        aria-label="密碼"
        aria-invalid={state.error ? true : undefined}
        aria-describedby={state.error ? 'login-error' : undefined}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <p id="login-error" className={styles.error} role="alert">
        {state.error}
      </p>
      <button className={styles.button} type="submit" disabled={pending}>
        登入
      </button>
    </form>
  )
}
