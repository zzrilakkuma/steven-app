import * as webpush from 'web-push'
import type { SendFn } from '@/lib/push/deliver'

type VapidEnv = Partial<Record<'VAPID_PUBLIC_KEY' | 'NEXT_PUBLIC_VAPID_PUBLIC_KEY' | 'VAPID_PRIVATE_KEY' | 'VAPID_SUBJECT', string>>

/** 用 VAPID 金鑰做出真的送法；缺任何一把就回 null。Vercel 上公鑰可以只設 NEXT_PUBLIC_VAPID_PUBLIC_KEY。 */
export function webPushSender(env: VapidEnv = process.env as VapidEnv): SendFn | null {
  const publicKey = env.VAPID_PUBLIC_KEY || env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const { VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env
  if (!publicKey || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return null
  const vapidDetails = { subject: VAPID_SUBJECT, publicKey, privateKey: VAPID_PRIVATE_KEY }
  return async (sub, payload) => {
    try {
      const r = await webpush.sendNotification(sub, payload, { vapidDetails })
      return { statusCode: r.statusCode }
    } catch (e) {
      const statusCode = (e as { statusCode?: number }).statusCode
      throw statusCode ? { statusCode } : e
    }
  }
}
