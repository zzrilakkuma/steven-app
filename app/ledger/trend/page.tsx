import GroupShell from '../../_ui/Group'
import { formatAmount } from '@/lib/ledger/format'
import { loadPayoffView, loadTrendView } from '@/lib/ledger/trend'
import { getDb } from '@/lib/server/db'
import LedgerHeader from '../_components/LedgerHeader'
import LoanPayoff from '../_components/LoanPayoff'
import TrendChart from '../_components/TrendChart'
import TrendList from '../_components/TrendList'
import styles from '../ledger.module.css'

export const metadata = { title: '記帳・走勢' }
export const dynamic = 'force-dynamic'

/** 「走勢」：淨值折線圖、貸款還完的走勢圖和每個月的總額清單。只讀，沒有寫入。 */
export default async function TrendPage() {
  const [view, payoff] = await Promise.all([loadTrendView(getDb()), loadPayoffView(getDb())])
  const latest = view.rows[0]

  return (
    <div className={styles.page}>
      <LedgerHeader current="trend" />
      <h1 className={styles.srOnly}>走勢</h1>
      {view.empty ? (
        <p className={`brand ${styles.emptyPanel}`}>結過一個月之後，這裡會有走勢</p>
      ) : (
        <>
          <GroupShell id="trend-chart" title="淨值" count={formatAmount(latest.net)}>
            <TrendChart view={view} />
          </GroupShell>
          {payoff && <LoanPayoff view={payoff} />}
          <GroupShell id="trend-months" title="每個月" count={`${view.rows.length} 個月`}>
            <TrendList rows={view.rows} />
          </GroupShell>
        </>
      )}
    </div>
  )
}
