// Web Crypto only：middleware 在 edge 跑，不能用 node:crypto。
export const SESSION_COOKIE = 'sa_session'
export const SESSION_MAX_AGE_S = 365 * 24 * 3600
const MIN_SECRET_BYTES = 32

const enc = new TextEncoder()

function toB64Url(buf: ArrayBuffer): string {
  let s = ''
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export async function mac(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toB64Url(await crypto.subtle.sign('HMAC', key, enc.encode(payload)))
}

export function secretOk(secret: string | undefined): secret is string {
  return !!secret && enc.encode(secret).length >= MIN_SECRET_BYTES
}

export async function signSession(secret: string, now: Date): Promise<string> {
  if (!secretOk(secret)) throw new Error('SESSION_SECRET must be at least 32 bytes')
  const exp = Math.floor(now.getTime() / 1000) + SESSION_MAX_AGE_S
  const payload = `v1.${exp}`
  return `${payload}.${await mac(secret, payload)}`
}

// 固定長度比較，避免從回應時間猜出簽章
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a)
  const y = enc.encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ (y[i % y.length] ?? 0)
  return diff === 0
}

export async function verifySession(token: string | undefined, secret: string | undefined, now: Date): Promise<boolean> {
  if (!token || !secretOk(secret)) return false
  const parts = token.split('.')
  if (parts.length !== 3 || parts[0] !== 'v1' || !/^\d+$/.test(parts[1])) return false
  if (Number(parts[1]) <= Math.floor(now.getTime() / 1000)) return false
  return safeEqual(parts[2], await mac(secret, `${parts[0]}.${parts[1]}`))
}

const PUBLIC_EXACT = new Set(['/login', '/login/setup', '/login/password', '/manifest.webmanifest', '/sw.js', '/favicon.ico'])
const PUBLIC_PREFIX = ['/apple-icon', '/icons/', '/fonts/', '/_next/']

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIX.some((p) => pathname.startsWith(p))
}

// 每個 Server Action 的第一行都要呼叫（login 本身除外）。
export async function requireSession(): Promise<void> {
  const { cookies } = await import('next/headers')
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!(await verifySession(token, process.env.SESSION_SECRET, new Date()))) {
    throw new Error('Unauthorized')
  }
}
