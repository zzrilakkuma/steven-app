// What Steven may type in about a loan (總共幾期, 第一期是哪個月). Optional: the payoff estimate works without them.

export const TERM_MAX = 600 // 50 years of monthly installments

/** 輸入框的字 → 期數：1 到 600 的整數；空的是 null，不對的是 undefined。 */
export function parseTerm(text: string): number | null | undefined {
  const t = text.trim()
  if (t === '') return null
  if (!/^\d{1,3}$/.test(t)) return undefined
  const n = Number(t)
  return n >= 1 && n <= TERM_MAX ? n : undefined
}

/** `<input type="month">` 的值 'YYYY-MM' → 'YYYY-MM-01'；空的是 null，不對的是 undefined。 */
export function parseFirstMonth(text: string): string | null | undefined {
  const t = text.trim()
  if (t === '') return null
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(t) ? `${t}-01` : undefined
}

export const isTerm = (v: unknown): v is number | null => v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= TERM_MAX)
export const isFirstMonth = (v: unknown): v is string | null => v === null || (typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(v))
