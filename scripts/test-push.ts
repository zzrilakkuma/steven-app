// 對所有訂閱送一則測試通知：npm run test-push（app 的設定頁也能送，但只送給那一台）
// 讀 DATABASE_URL 與 VAPID_*；endpoint 只印前 32 字（repo 公開，log 也可能被貼出去）。
import { existsSync } from 'node:fs'
import { createDb } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'
import { TEST_PAYLOAD } from '@/lib/push/test'
import { webPushSender } from '@/lib/push/webpush'

async function main(): Promise<number> {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const { DATABASE_URL } = process.env
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not set')
  const send = webPushSender()
  if (!send) throw new Error('VAPID_* is not set')

  const db = createDb(DATABASE_URL)
  const subs = await db.select().from(pushSubscriptions)
  if (subs.length === 0) {
    console.log('no subscriptions')
    return 1
  }
  let ok = 0
  for (const s of subs) {
    let status: number | string
    try {
      status = (await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, TEST_PAYLOAD)).statusCode
    } catch (e) {
      status = (e as { statusCode?: number }).statusCode ?? 'network error'
    }
    if (typeof status === 'number' && status >= 200 && status < 300) ok++
    console.log(`${s.deviceName ?? '?'}  ${s.endpoint.slice(0, 32)}…  ${status}`)
  }
  return ok === subs.length ? 0 : 1
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
