// 每筆貸款推估的還清月份：DATABASE_URL="…" npx tsx scripts/loan-payoff.ts
// 只讀：整段在 READ ONLY 的 transaction 裡，資料庫會擋掉任何寫入。
import { createDb, type Db } from '@/db/client'
import { formatAmount } from '@/lib/ledger/format'
import { loadPayoffView } from '@/lib/ledger/trend'

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const db = createDb(url)
  const view = await db.transaction((tx) => loadPayoffView(tx as unknown as Db), { accessMode: 'read only' })
  if (!view) console.log('沒有貸款')
  else console.table([...view.loans, view.total].map((l) => ({ 貸款: l.name, 餘額: formatAmount(l.balance), 結過幾個月: l.history.length, 結論: l.headline, 說明: l.note, 依據: l.how })))
  await db.$client.end()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
