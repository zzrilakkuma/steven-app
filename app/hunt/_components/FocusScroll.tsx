'use client'

import { useEffect } from 'react'

const HIGHLIGHT_MS = 1000

/** 推播點開 /hunt?focus=…：把那個 place 的列捲到中間，外框亮 1 秒。減少動態時直接跳過去。 */
export default function FocusScroll({ placeId }: { placeId: number }) {
  useEffect(() => {
    const el = document.getElementById(`place-${placeId}`)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    el.setAttribute('data-focused', '')
    const t = window.setTimeout(() => el.removeAttribute('data-focused'), HIGHLIGHT_MS)
    return () => {
      window.clearTimeout(t)
      el.removeAttribute('data-focused')
    }
  }, [placeId])
  return null
}
