// 銀行寫的店名 → 我們認得的一家店。純函式，規則都在下面兩張表。

/** One shop as the owner thinks of it. `key` is what a category rule is stored under; `name` is what the screen shows. */
export type Merchant = { key: string; name: string }

/** 寫法差太多、清不成同一個字串的店。第一個對到的算。 */
const SAME_SHOP: [RegExp, string][] = [
  [/^spotify\b/i, 'Spotify'],
  [/google\s*\*\s*g1|google[\s*]*one\b/i, 'Google One'],
  // 單獨的 ANTHROPIC 是 API 用量，不是訂閱，不併進來
  [/^anthropic\s*\*\s*claude|^claude\.ai\b/i, 'Claude'],
  [/蝦皮/, '蝦皮'],
  [/(^|[^a-z])momo([^a-z]|$)/i, 'momo'],
  [/^(www\.)?grab(\.com)?$/i, 'Grab'],
  [/^netflix(\.com)?$/i, 'Netflix'],
]

/** 店名後面每一筆都可能不同的尾巴 */
const TAILS: RegExp[] = [
  // 括號，銀行可能截掉右半邊
  /\s*\([^()]*\)?$/,
  // 交易序號：6 碼以上、含數字。更短的是分店編號，要留著
  /[\s#]+(?=[a-z]*\d)[a-z\d]{6,}$/i,
]

function stripTails(name: string): string {
  const next = TAILS.reduce((s, tail) => s.replace(tail, ''), name)
  return next === name ? name : stripTails(next)
}

/** null when the bank wrote no shop name (or nothing is left after cleaning). */
export function readMerchant(raw: string | null): Merchant | null {
  const text = (raw ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ')
  const cleaned = stripTails(text)
  const name = SAME_SHOP.find(([pattern]) => pattern.test(cleaned))?.[1] ?? cleaned
  return name ? { key: name.toLowerCase(), name } : null
}
