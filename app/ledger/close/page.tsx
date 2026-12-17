import { parseStep } from '@/lib/ledger/closeFlow'
import { loadMonthView } from '@/lib/ledger/month'
import { loadRecurringRows } from '@/lib/ledger/recurring'
import { buildRecurringView } from '@/lib/ledger/recurringView'
import { getDb } from '@/lib/server/db'
import { taipeiMonth } from '@/lib/time'
import MonthlyScreen from '../_components/MonthlyScreen'
import CloseSteps from './CloseSteps'
import FlowFooter from './FlowFooter'
import FlowHeader from './FlowHeader'

export const metadata = { title: '記帳・月結' }
export const dynamic = 'force-dynamic'

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * 月結流程：把「這個月」拆成四步（資產 → 負債 → 固定支出 → 總結），一步一個畫面。
 * 步驟寫在網址 ?step=，重新整理和上一頁都留在同一步。只結台灣時間的當月；過去的月份從走勢進去改。
 */
export default async function ClosePage({ searchParams }: { searchParams: Promise<{ step?: string | string[] }> }) {
  const step = parseStep(first((await searchParams).step))
  const month = taipeiMonth(new Date())
  const db = getDb()
  const header = <FlowHeader current={step} />

  if (step === 'monthly') {
    return (
      <>
        <MonthlyScreen rows={await loadRecurringRows(db)} month={month} top={header} />
        <FlowFooter step={step} />
      </>
    )
  }

  const [view, recurring] = await Promise.all([loadMonthView(db, month), step === 'summary' ? loadRecurringRows(db) : []])
  return <CloseSteps view={view} step={step} monthlyTotal={buildRecurringView(recurring, month).total} top={header} />
}
