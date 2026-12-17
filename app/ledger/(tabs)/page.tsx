import { parseMonthParam } from '@/lib/ledger/format'
import { loadMonthView } from '@/lib/ledger/month'
import { getDb } from '@/lib/server/db'
import { taipeiMonth } from '@/lib/time'
import LedgerHeader from '../_components/LedgerHeader'
import MonthScreen from '../_components/MonthScreen'

export const metadata = { title: '記帳' }
export const dynamic = 'force-dynamic'

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** 「這個月」：台灣時間的當月。?month=YYYY-MM 開過去的月份，畫面一樣（走勢的月份清單連到這裡）。 */
export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const sp = await searchParams
  const now = new Date()
  const month = parseMonthParam(first(sp.month), now)
  const view = await loadMonthView(getDb(), month)
  // 過去的月份是從走勢點進來的：左上返回走勢，切換標在「走勢」。當月（底部導覽進來的）不放返回。
  const past = month !== taipeiMonth(now)

  return <MonthScreen view={view} top={<LedgerHeader current={past ? 'trend' : 'month'} back={past} />} flowHref={past ? undefined : '/ledger/close'} />
}
