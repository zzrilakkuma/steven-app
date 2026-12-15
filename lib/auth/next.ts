// 登入後要回去的頁：只接受站內路徑，否則回 /hunt。
// 瀏覽器會先剝掉 tab / CR / LF 才解析，所以控制字元要擋；再用 URL 解析確認 origin 沒變。
const FALLBACK = '/hunt'
const BASE = 'http://x'

export function safeNext(raw: unknown): string {
  if (typeof raw !== 'string') return FALLBACK
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return FALLBACK
  if (/[\u0000-\u001f\u007f]/.test(raw)) return FALLBACK
  try {
    const u = new URL(raw, BASE)
    if (u.origin !== BASE) return FALLBACK
    const out = u.pathname + u.search + u.hash
    // 點段落正規化後可能變成 //host（例如 /.//evil.com），要再擋一次
    if (out.startsWith('//') || out.startsWith('/\\')) return FALLBACK
    return out
  } catch {
    return FALLBACK
  }
}
