import { parseMonthParam } from '@/lib/ledger/format'
import { loadMonthView } from '@/lib/ledger/month'
import { loadRecurringRows } from '@/lib/ledger/recurring'
import { buildSpendingView } from '@/lib/ledger/spendingView'
import { loadPayoffView } from '@/lib/ledger/trend'
import { getDb } from '@/lib/server/db'
import { taipeiMonth } from '@/lib/time'
import LedgerHeader from './_components/LedgerHeader'
import MonthScreen from './_components/MonthScreen'

export const metadata = { title: '記帳' }
export const dynamic = 'force-dynamic'

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** 「這個月」：台灣時間的當月。?month=YYYY-MM 開過去的月份，畫面一樣（走勢的月份清單連到這裡）。 */
export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const sp = await searchParams
  const now = new Date()
  const month = parseMonthParam(first(sp.month), now)
  // 過去的月份是從走勢點進來的：左上返回走勢，切換標在「走勢」。當月（底部導覽進來的）不放返回。
  const past = month !== taipeiMonth(now)
  // 哪個月還完是從最近一次結帳往後估的，所以只放在當月
  const [view, payoff, recurring] = await Promise.all([loadMonthView(getDb(), month), past ? null : loadPayoffView(getDb()), loadRecurringRows(getDb())])
  // 跟總額的「比上次」比同一個月：沒結帳的月份沒有記錄
  const spending = buildSpendingView(recurring, month, view.previous?.month ?? null)

  return <MonthScreen view={view} payoff={payoff} spending={spending} top={<LedgerHeader current={past ? 'trend' : 'month'} back={past} />} />
}
