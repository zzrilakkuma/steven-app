import SetupForm from './SetupForm'
import { safeNext } from '@/lib/auth/next'
import styles from '../login.module.css'

export default async function SetupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams
  return (
    <div className={styles.page}>
      <h1 className={`brand ${styles.title}`}>設定 passkey</h1>
      <SetupForm next={safeNext(Array.isArray(next) ? next[0] : next)} />
    </div>
  )
}
