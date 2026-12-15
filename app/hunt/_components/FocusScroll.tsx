'use client'

import { useEffect } from 'react'

const HIGHLIGHT_MS = 1000

/** 捲完就把網址上的 focus 拿掉（replaceState，不多一筆歷史）：之後每次標記都會重新整理 /hunt，
 *  帶著 focus 會再查一次它屬於哪個分頁，萬一換了分頁就被轉走、復原列也跟著不見。 */
function dropFocusFromUrl() {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('focus')) return
    url.searchParams.delete('focus')
    window.history.replaceState(null, '', url) // null：讓 Next 知道網址變了
  } catch {
    // 拿不掉只是網址上多一個 focus，不影響畫面
  }
}

/** 推播點開 /hunt?focus=…：把那個 place 的列捲到中間，外框亮 1 秒。減少動態時直接跳過去。 */
export default function FocusScroll({ placeId }: { placeId: number }) {
  useEffect(() => {
    const el = document.getElementById(`place-${placeId}`)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    el.setAttribute('data-focused', '')
    dropFocusFromUrl()
    const t = window.setTimeout(() => el.removeAttribute('data-focused'), HIGHLIGHT_MS)
    return () => {
      window.clearTimeout(t)
      el.removeAttribute('data-focused')
    }
  }, [placeId])
  return null
}
