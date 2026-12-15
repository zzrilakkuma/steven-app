import Link from 'next/link'
import { clockStamp } from '@/lib/hunt/stamp'
import { getDb } from '@/lib/server/db'
import { getSettings, lastCrawl, type LastCrawl } from '@/lib/settings'
import { CRITERIA_ROWS } from '@/lib/ui/criteriaText'
import BackButton from '../hunt/_components/BackButton'
import { BackIcon } from '../hunt/_components/icons'
import PauseToggle from './_components/PauseToggle'
import PushToggle from './_components/PushToggle'
import { logoutAction } from './actions'
import styles from './settings.module.css'

export const metadata = { title: '設定' }
export const dynamic = 'force-dynamic'

const RESULT: Record<LastCrawl['result'], string> = { ok: '成功', failed: '失敗', paused: '暫停中' }

export default async function SettingsPage() {
  const db = getDb()
  const [cfg, run] = await Promise.all([getSettings(db), lastCrawl(db)])

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <BackButton fallback="/hunt" />
        <h1 className={`brand ${styles.title}`}>設定</h1>
      </header>

      <section className={styles.sheet} aria-label="找房與通知">
        <PauseToggle initial={cfg.searchPaused} />
        <PushToggle vapidPublicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''} />
        <div className={styles.row}>
          <p className={`${styles.label} ${styles.rowText}`}>上次抓 591</p>
          <p className={`${styles.value} num`}>{run ? `${clockStamp(run.at)}・${RESULT[run.result]}` : '還沒抓過'}</p>
        </div>
      </section>

      <section className={styles.sheet} aria-labelledby="criteria-title">
        <div className={styles.criteria}>
          <h2 id="criteria-title" className={styles.label}>
            找房條件
          </h2>
          <dl className={styles.criteriaList}>
            {CRITERIA_ROWS.map(([label, rule]) => (
              <div key={label} className={styles.criteriaItem}>
                <dt>{label}</dt>
                <dd className="num">{rule}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <nav className={styles.sheet} aria-label="說明">
        <Link href="/welcome" className={styles.linkRow}>
          重新看開始用說明
          <BackIcon className={styles.chevron} />
        </Link>
      </nav>

      <form action={logoutAction} className={styles.sheet} aria-label="帳號">
        <button type="submit" className={`${styles.linkRow} ${styles.buttonRow}`}>
          登出
        </button>
      </form>
    </div>
  )
}
