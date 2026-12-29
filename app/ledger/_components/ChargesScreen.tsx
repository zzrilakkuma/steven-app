import Link from 'next/link'
import GroupShell from '../../_ui/Group'
import controls from '../../_ui/controls.module.css'
import { shiftMonth, type ChargesView } from '@/lib/ledger/chargesView'
import { formatAmount, monthLabel } from '@/lib/ledger/format'
import { percentLabel } from '@/lib/ledger/spendingView'
import ledger from '../ledger.module.css'
import styles from '../charges.module.css'

const monthHref = (month: string) => `/ledger/charges?month=${month.slice(0, 7)}`

/**
 * 「消費」：一個月的刷卡，全部從銀行的通知信讀來，沒有要填的東西，也不能改。
 * 頂端是合計，下面一天一組（新的在前，每天打開先看到最近刷的），再下面是花在哪幾類，最後說明資料範圍。數字不動畫（原則 2、4）。
 */
export default function ChargesScreen({ view, top, older, newer }: { view: ChargesView; top: React.ReactNode; older: boolean; newer: boolean }) {
  const longest = Math.max(0, ...view.categories.map((c) => c.amount))
  return (
    <div className={ledger.page}>
      {top}
      <section className={ledger.summary} aria-label="消費">
        <header className={ledger.head}>
          <h1 className={`${ledger.month} num`}>{monthLabel(view.month)}</h1>
          {view.through && <span className={`${ledger.status} num`}>到 {view.through}</span>}
        </header>
        {view.count > 0 && (
          <div className={styles.answer}>
            <p className={`${styles.headline} num`}>刷了 {formatAmount(view.total)}</p>
            <p className={`${styles.note} num`}>
              {view.count} 筆{view.foreign > 0 && `・其中 ${view.foreign} 筆外幣沒算進來`}
            </p>
          </div>
        )}
        {view.notices.map((n) => (
          <p key={n} className={styles.notice}>
            {n}
          </p>
        ))}
        {(older || newer) && (
          <nav className={styles.months} aria-label="換月份">
            {older && (
              <Link href={monthHref(shiftMonth(view.month, -1))} className={`${styles.monthLink} ${controls.press} num`} scroll={false}>
                ‹ {monthLabel(shiftMonth(view.month, -1))}
              </Link>
            )}
            {newer && (
              <Link href={monthHref(shiftMonth(view.month, 1))} className={`${styles.monthLink} ${styles.monthNext} ${controls.press} num`} scroll={false}>
                {monthLabel(shiftMonth(view.month, 1))} ›
              </Link>
            )}
          </nav>
        )}
      </section>

      {view.empty && <p className={`brand ${ledger.emptyPanel}`}>{view.empty}</p>}

      {view.days.map((d) => (
        <GroupShell key={d.date} id={`charges-${d.date}`} title={d.label} count={formatAmount(d.subtotal)}>
          <ul className={styles.rows}>
            {d.lines.map((l) => (
              <li key={l.id} className={styles.charge}>
                <span className={styles.main}>
                  <span className={styles.name}>{l.title}</span>
                  <span className={`${styles.sub} num`}>{l.sub}</span>
                </span>
                <span className={`${styles.amount} num`}>{l.amount}</span>
              </li>
            ))}
          </ul>
        </GroupShell>
      ))}
      {view.categories.length > 0 && (
        <GroupShell id="charges-categories" title="花在哪" count={`${view.categories.length} 類`}>
          <ul className={styles.rows}>
            {view.categories.map((c) => (
              <li key={c.category} className={styles.category}>
                <p className={styles.line}>
                  <span className={styles.categoryName}>{c.category}</span>
                  <span className={`${styles.categoryAmount} num`}>
                    {formatAmount(c.amount)}
                    <span className={styles.share}>{percentLabel(c.share)}</span>
                  </span>
                </p>
                <div className={styles.track} aria-hidden="true">
                  {c.amount > 0 && <span className={styles.bar} style={{ inlineSize: `${(c.amount / longest) * 100}%` }} />}
                </div>
              </li>
            ))}
          </ul>
        </GroupShell>
      )}

      <p className={styles.scopePanel}>只有國泰世華的刷卡，從通知信讀來，通常隔天下午才會出現。金額是刷卡當下授權的，退款、分期、手續費不在裡面，跟帳單會有差。</p>
    </div>
  )
}
