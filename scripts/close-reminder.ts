// 月結提醒，由 crawl workflow 每小時跑：npm run close-reminder
// 只看不送（整段在 READ ONLY 的 transaction 裡）：npm run close-reminder -- --plan
import { existsSync } from 'node:fs'
import { createDb } from '@/db/client'
import { closeReminder, loadSnapshots, remindToClose, reminderDays, usualCloseDay } from '@/lib/notify/closeReminder'
import { webPushSend } from '@/lib/notify/webPush'
import { taipeiMonth } from '@/lib/time'

async function main(): Promise<number> {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const db = createDb(url)
  try {
    if (process.argv.includes('--plan')) {
      const snapshots = await db.transaction((tx) => loadSnapshots(tx), { accessMode: 'read only' })
      const closeDay = usualCloseDay(snapshots)
      console.log(`平常結帳日：${closeDay} 號`)
      const [y, m] = taipeiMonth(new Date()).split('-').map(Number)
      for (const ahead of [0, 1, 2]) {
        const month = new Date(Date.UTC(y, m - 1 + ahead, 1)).toISOString().slice(0, 10)
        const closed = snapshots.some((s) => s.month === month && s.closedAt)
        const { title, body, url: link } = closeReminder(month)
        console.log(month.slice(0, 7), closed ? '已經結了，不發' : `${reminderDays(month, closeDay).join('、')}　${title}／${body}　${link}`)
      }
      return 0
    }
    const send = webPushSend()
    if (!send) {
      console.log('close reminder: VAPID not configured')
      return 0
    }
    const result = await remindToClose(db, send, new Date())
    console.log(`close reminder: ${result}`)
    return result === 'not delivered' ? 1 : 0
  } finally {
    await db.$client.end()
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? `${e.name}: ${e.message}` : 'unknown error')
    process.exit(1)
  },
)
