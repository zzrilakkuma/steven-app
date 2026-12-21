import { URL_MAX } from './limits'

/** What an account itself holds, in every month: where to look its balance up, and a loan's original amount and schedule. */
export type AccountDetails = { lookupUrl: string | null; originalAmount: number | null; termMonths: number | null; firstPaymentMonth: string | null }

/** What the 查詢網址 box holds: nothing, a usable http(s) link, or something that is not one. */
export type UrlInput = { kind: 'empty' } | { kind: 'ok'; url: string } | { kind: 'invalid' }

/** 輸入框的字 → 查詢網址。只收 http(s)，其他（javascript:、沒有協定的字）都算不對。 */
export function parseLookupUrl(text: string): UrlInput {
  const t = text.trim()
  if (t === '') return { kind: 'empty' }
  if (t.length > URL_MAX) return { kind: 'invalid' }
  try {
    const { protocol } = new URL(t)
    return protocol === 'https:' || protocol === 'http:' ? { kind: 'ok', url: t } : { kind: 'invalid' }
  } catch {
    return { kind: 'invalid' }
  }
}

/** The same rule for a value that is already a nullable string (the Server Action side). */
export function isLookupUrl(v: unknown): v is string | null {
  return v === null || (typeof v === 'string' && parseLookupUrl(v).kind === 'ok' && v === v.trim())
}
