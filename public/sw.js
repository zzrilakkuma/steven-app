// steven-app service worker：只處理推播，不做 fetch 快取（不離線）。
// 推播內容是 lib/notify/send.ts 送的 JSON：{ title, body, url }。

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

/** 只開本站的網址；其他（或壞掉的）一律回小報。 */
function sameOriginUrl(raw) {
  try {
    const u = new URL(typeof raw === 'string' && raw ? raw : '/hunt', self.location.origin)
    return u.origin === self.location.origin ? u.href : new URL('/hunt', self.location.origin).href
  } catch {
    return new URL('/hunt', self.location.origin).href
  }
}

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  // iOS 規定每則推播都要顯示通知，否則會撤銷訂閱：拿不到內容也照樣顯示
  const title = typeof data.title === 'string' && data.title ? data.title : 'steven-app'
  const body = typeof data.body === 'string' ? data.body : ''
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      data: { url: sameOriginUrl(data.url) },
      icon: '/icons/192',
      badge: '/icons/96',
      lang: 'zh-Hant',
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = sameOriginUrl(event.notification.data && event.notification.data.url)
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin)
      if (win) {
        await win.focus()
        try {
          await win.navigate(url)
          return
        } catch {
          // 這個視窗不受 service worker 控制時 navigate 會失敗，改開新的
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
