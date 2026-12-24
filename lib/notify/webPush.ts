import * as webpush from 'web-push'
import type { SendFn } from '@/lib/notify/send'

/** 用環境變數裡的 VAPID 金鑰送推播；沒設就回 null。 */
export function webPushSend(): SendFn | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return null
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
  return async (sub, payload) => {
    try {
      const r = await webpush.sendNotification(sub, payload)
      return { statusCode: r.statusCode }
    } catch (e) {
      const statusCode = (e as { statusCode?: number }).statusCode
      throw statusCode ? { statusCode } : e
    }
  }
}
