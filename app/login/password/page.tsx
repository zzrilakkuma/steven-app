import PasswordForm from './PasswordForm'
import { safeNext } from '@/lib/auth/next'
import styles from '../login.module.css'

export default async function PasswordPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams
  return (
    <div className={styles.page}>
      <h1 className={`brand ${styles.title}`}>用密碼登入</h1>
      <PasswordForm next={safeNext(Array.isArray(next) ? next[0] : next)} />
    </div>
  )
}
