import { ParseError } from './types'

export { ParseError }

const MARKER = 'window.__NUXT__='

// 這些名字在被評估的 script 裡遮成 undefined，只降低誤用風險，並非安全隔離。
const SHADOWED = [
  'require', 'process', 'module', 'exports', 'global', 'globalThis', 'window', 'self',
  'Buffer', 'fetch', 'setTimeout', 'setInterval', 'setImmediate',
]

/**
 * 取出 591 頁面內嵌的 `window.__NUXT__=(function(a,b,…){return {…}}(值…))` 並求值。
 * 只評估該 script 裡的這一段運算式；不傳入 require/process 等並把常見全域名稱遮成 undefined，
 * 但這「不是」隔離沙箱：被評估的程式碼仍跑在本行程內（可信任來源為前提，僅限個人爬蟲）。
 */
export function parseNuxtPayload(html: string): unknown {
  const start = html.indexOf(MARKER)
  if (start < 0) throw new ParseError('頁面沒有 __NUXT__ 資料')
  const end = html.indexOf('</script>', start)
  const expr = html
    .slice(start + MARKER.length, end < 0 ? undefined : end)
    .trim()
    .replace(/;+\s*$/, '')
  if (!expr.startsWith('(function(') && !expr.startsWith('{')) {
    throw new ParseError('__NUXT__ 不是預期的格式')
  }
  try {
    const fn = new Function(...SHADOWED, `"use strict"; return (${expr})`)
    return fn(...SHADOWED.map(() => undefined))
  } catch (e) {
    throw new ParseError(`__NUXT__ 求值失敗：${(e as Error).message}`)
  }
}
