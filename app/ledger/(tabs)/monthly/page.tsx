import { loadRecurringRows } from '@/lib/ledger/recurring'
import { getDb } from '@/lib/server/db'
import { taipeiMonth } from '@/lib/time'
import LedgerHeader from '../../_components/LedgerHeader'
import MonthlyScreen from '../../_components/MonthlyScreen'

export const metadata = { title: '記帳・固定支出' }
export const dynamic = 'force-dynamic'

/** 「固定支出」：台灣時間當月的每月固定支出，按類別分組。 */
export default async function MonthlyPage() {
  const rows = await loadRecurringRows(getDb())
  return <MonthlyScreen rows={rows} month={taipeiMonth(new Date())} top={<LedgerHeader current="monthly" />} />
}
