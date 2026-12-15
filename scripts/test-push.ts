// 對所有訂閱送一則測試通知：npm run test-push
// 讀 DATABASE_URL 與 VAPID_*；endpoint 只印前 32 字（repo 公開，log 也可能被貼出去）。
import { existsSync } from 'node:fs'
import * as webpush from 'web-push'
import { createDb } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'

const PAYLOAD = JSON.stringify({ title: '測試通知', body: '看得到這則就設定好了', url: '/hunt' })

async function main(): Promise<number> {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const { DATABASE_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env
  if (!DATABASE_URL) throw new Error('DATABASE_URL is not set')
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) throw new Error('VAPID_* is not set')
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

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
      status = (await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, PAYLOAD))
        .statusCode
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
