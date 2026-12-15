// 登入後要回去的頁：只接受站內路徑（/ 開頭、不是 //、不含反斜線），否則回 /hunt。
export function safeNext(raw: unknown): string {
  if (typeof raw !== 'string') return '/hunt'
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/hunt'
  return raw
}
