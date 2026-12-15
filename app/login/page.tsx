import LoginForm from './LoginForm'
import { safeNext } from '@/lib/auth/next'
import styles from './login.module.css'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams
  return (
    <div className={styles.page}>
      <h1 className={`brand ${styles.title}`}>登入</h1>
      <LoginForm next={safeNext(Array.isArray(next) ? next[0] : next)} />
    </div>
  )
}
