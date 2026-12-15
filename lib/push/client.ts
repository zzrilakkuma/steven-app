// 瀏覽器端的推播工具（只在 client component 裡呼叫）。
import { subscribeAction, unsubscribeAction } from '@/app/settings/actions'

const SW_URL = '/sw.js'

export type SubscribeResult = { ok: true } | { ok: false; reason: 'denied' | 'dismissed' | 'unsupported' | 'failed' }

/** 從主畫面打開（iOS 只有這時候能推播）。 */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

/** iOS 16.4 以上從主畫面打開、或桌面瀏覽器。 */
export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function permission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported'
}

function register(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register(SW_URL, { scope: '/' })
}

// VAPID 公鑰是 base64url，pushManager 要 Uint8Array
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replaceAll('-', '+').replaceAll('_', '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return reg ? reg.pushManager.getSubscription() : null
}

/**
 * 一定要在按鈕的 click 裡直接呼叫：iOS 只在使用者親手按下時才肯跳權限視窗，
 * 所以 requestPermission 是第一個 await。
 */
export async function subscribe(vapidPublicKey: string): Promise<SubscribeResult> {
  if (!pushSupported() || !vapidPublicKey) return { ok: false, reason: 'unsupported' }
  const granted = await Notification.requestPermission()
  if (granted !== 'granted') return { ok: false, reason: granted === 'denied' ? 'denied' : 'dismissed' }
  try {
    const reg = await register()
    await navigator.serviceWorker.ready
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublicKey) }))
    const saved = await subscribeAction(sub.toJSON())
    return saved.ok ? { ok: true } : { ok: false, reason: 'failed' }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}

/** 關掉這台：瀏覽器退訂，並刪掉資料庫裡這台的訂閱。 */
export async function unsubscribe(): Promise<boolean> {
  try {
    const sub = await currentSubscription()
    if (!sub) return true
    const { endpoint } = sub
    await sub.unsubscribe()
    return (await unsubscribeAction(endpoint)).ok
  } catch {
    return false
  }
}
