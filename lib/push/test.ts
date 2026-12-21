import { eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { pushSubscriptions } from '@/db/schema'
import { deliver, type Delivery, type SendFn } from '@/lib/push/deliver'

export const TEST_PAYLOAD = JSON.stringify({ title: '測試通知', body: '看得到這則就設定好了', url: '/hunt' })

/** 只送給這台（依 endpoint）。資料庫裡沒有這台就回 gone，呼叫端請使用者關掉再打開。 */
export async function sendTestPush(db: Db, endpoint: string, send: SendFn, now: Date): Promise<Delivery> {
  const [s] = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint))
  if (!s) return 'gone'
  return deliver(db, s, TEST_PAYLOAD, send, now)
}
