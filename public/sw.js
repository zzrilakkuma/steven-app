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
      try {
        // 只拿受這個 service worker 控制的視窗：未受控的視窗 navigate 會 throw
        const wins = await self.clients.matchAll({ type: 'window' })
        const win = wins.find((w) => new URL(w.url).origin === self.location.origin)
        if (win) {
          // 先 navigate 再 focus：先 focus 會用掉這次點擊給的開窗權限，navigate 失敗時就開不了新視窗
          const navigated = await win.navigate(url)
          await (navigated || win).focus()
          return
        }
      } catch {
        // navigate 或 focus 失敗：直接開新視窗，不先 focus
      }
      try {
        await self.clients.openWindow(url)
      } catch {
        // 開不了就算了：通知已經關掉，不讓一次失敗把 handler 弄壞
      }
    })(),
  )
})
