// 瀏覽器端的推播工具（只在 client component 裡呼叫）。
import { subscribeAction, testPushAction, unsubscribeAction, type TestPushResult } from '@/app/settings/actions'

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

/** 關掉這台：先刪掉資料庫裡這台的訂閱，成功了才讓瀏覽器退訂（失敗時兩邊都還在，可以再試）。 */
export async function unsubscribe(): Promise<boolean> {
  try {
    const sub = await currentSubscription()
    if (!sub) return true
    if (!(await unsubscribeAction(sub.endpoint)).ok) return false
    await sub.unsubscribe()
    return true
  } catch {
    return false
  }
}

/**
 * 瀏覽器有訂閱、權限也還在時，把訂閱再送一次給伺服器（upsert，重送無害）。
 * 伺服器可能因為 404/410 清掉過這一列；重送後推播就恢復。失敗不出聲。
 */
export async function resyncSubscription(): Promise<boolean> {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return false
    const sub = await currentSubscription()
    if (!sub) return false
    return (await subscribeAction(sub.toJSON())).ok
  } catch {
    return false
  }
}

/** 送一則測試通知給這台。先把訂閱再存一次，伺服器清掉過也送得到。 */
export async function sendTestToThisDevice(): Promise<TestPushResult> {
  try {
    const sub = await currentSubscription()
    if (!sub) return { ok: false, reason: 'gone' }
    await resyncSubscription()
    return await testPushAction(sub.endpoint)
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
