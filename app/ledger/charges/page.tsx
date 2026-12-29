import { loadCharges } from '@/lib/ledger/charges'
import { buildChargesView } from '@/lib/ledger/chargesView'
import { parseMonthParam } from '@/lib/ledger/format'
import { getDb } from '@/lib/server/db'
import { taipeiMonth } from '@/lib/time'
import ChargesScreen from '../_components/ChargesScreen'
import LedgerHeader from '../_components/LedgerHeader'

export const metadata = { title: '記帳・消費' }
export const dynamic = 'force-dynamic'

/** 「消費」：台灣時間當月（或網址 ?month=YYYY-MM 那個月）的刷卡。只讀，沒有寫入。 */
export default async function ChargesPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const raw = (await searchParams).month
  const now = new Date()
  const current = taipeiMonth(now)
  const month = parseMonthParam(typeof raw === 'string' ? raw : undefined, now)
  const data = await loadCharges(getDb(), month)
  const view = buildChargesView(data.rows, month, current, data.mail, data.rules)
  return (
    <ChargesScreen
      view={view}
      top={<LedgerHeader current="charges" />}
      // 更早的月份有紀錄才能往前；往後最多到這個月
      older={data.firstMonth !== null && data.firstMonth < month}
      newer={month < current}
    />
  )
}
