import BottomNav from '../_ui/BottomNav'
import { UndoProvider } from '../_ui/UndoBar'
import { parseMonthParam } from '@/lib/ledger/format'
import { loadMonthView } from '@/lib/ledger/month'
import { getDb } from '@/lib/server/db'
import MonthScreen from './_components/MonthScreen'

export const metadata = { title: '記帳' }
export const dynamic = 'force-dynamic'

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** 「這個月」：台灣時間的當月。?month=YYYY-MM 開過去的月份，畫面一樣（之後的走勢會連到這裡）。 */
export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const sp = await searchParams
  const month = parseMonthParam(first(sp.month), new Date())
  const view = await loadMonthView(getDb(), month)

  return (
    <UndoProvider>
      <MonthScreen view={view} />
      <BottomNav current="ledger" />
    </UndoProvider>
  )
}
