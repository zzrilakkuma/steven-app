// 國泰世華「消費彙整通知」的信 → 一筆一筆的刷卡。純函式，不碰資料庫。
//
// 信是巢狀表格。每筆消費是一張表、四列：
//   卡別｜行動卡號後4碼｜授權日期｜授權時間｜消費地區   （欄名）
//   正卡｜6600        ｜2026/12/24｜20:37  ｜TW        （值）
//   消費金額｜商店名稱｜消費類別｜備註                  （欄名）
//   NT$1,300｜某某公司｜交通∕運輸｜                     （值）
// 前面有一格「卡號後4碼： 1126」，管到下一個卡號為止。
// 這裡照欄名對值，不照位置，銀行多加一欄也不會錯位。

export const CATHAY_SENDER_DOMAIN = 'pxbillrc01.cathaybk.com.tw'
export const CATHAY_SUBJECT = '消費彙整通知'

export type ParsedCharge = {
  cardLast4: string
  cardKind: string | null
  mobileLast4: string | null
  /** 'YYYY-MM-DD'，台北的日期 */
  authorizedOn: string
  /** 'HH:MM' */
  authorizedTime: string
  region: string | null
  /** NT$ 寫成 'TWD'；其他照信上的寫法（例如 'US$'） */
  currency: string
  amount: number
  merchant: string | null
  category: string | null
}

export type ParsedMail = { charges: ParsedCharge[]; problems: string[] }

export function isCathayChargeMail(fromAddress: string, subject: string): boolean {
  return fromAddress.toLowerCase().endsWith(`@${CATHAY_SENDER_DOMAIN}`) && subject.includes(CATHAY_SUBJECT)
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decode(text: string): string {
  return text
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? whole
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(point) && point <= 0x10ffff ? String.fromCodePoint(point) : whole
    })
    .replace(/[\s\u00a0\u3000]+/g, ' ')
    .trim()
}

/** 每個 <tr> 裡只含文字的儲存格。包著別的表格的外層儲存格不會被算進來。 */
function leafRows(html: string): string[][] {
  return html
    .split(/<tr\b/i)
    .slice(1)
    .map((row) => [...row.matchAll(/<td\b[^>]*>([^<]*)<\/td>/gi)].map((m) => decode(m[1])))
    .filter((cells) => cells.length > 0)
}

const blank = (v: string | undefined): string | null => (v ? v : null)

function parseAmount(text: string): { currency: string; amount: number } | null {
  const m = /^([A-Za-z]{0,3}\$)\s*([\d,]+(?:\.\d+)?)$/.exec(text)
  if (!m) return null
  const amount = Math.round(Number(m[2].replace(/,/g, '')))
  if (!Number.isSafeInteger(amount) || amount > 2_000_000_000) return null
  return { currency: m[1].toUpperCase() === 'NT$' ? 'TWD' : m[1].toUpperCase(), amount }
}

function parseDay(text: string): string | null {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(text)
  if (!m) return null
  const day = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  const d = new Date(`${day}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day ? day : null
}

const parseTime = (text: string): string | null => (/^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? text : null)

export function parseCathayMail(html: string): ParsedMail {
  const rows = leafRows(html)
  const charges: ParsedCharge[] = []
  const problems: string[] = []
  let card: string | null = null
  let when: Record<string, string> | null = null

  const zip = (labels: string[], values: string[] | undefined) => Object.fromEntries(labels.map((l, i) => [l, values?.[i] ?? '']))

  for (let i = 0; i < rows.length; i++) {
    const cells = rows[i]
    const cardCell = cells.map((c) => /卡號後\s*4\s*碼\s*[:：]\s*(\d{4})$/.exec(c)).find(Boolean)
    if (cardCell && !cells.includes('授權日期')) {
      card = cardCell[1]
      continue
    }
    if (cells.includes('授權日期')) {
      when = zip(cells, rows[++i])
      continue
    }
    if (!cells.includes('消費金額')) continue
    const what = zip(cells, rows[++i])
    const n = charges.length + problems.length + 1
    const money = parseAmount(what['消費金額'])
    const day = when && parseDay(when['授權日期'])
    const time = when && parseTime(when['授權時間'])
    if (!card) problems.push(`第 ${n} 筆找不到卡號`)
    else if (!day || !time) problems.push(`第 ${n} 筆的授權日期或時間看不懂`)
    else if (!money) problems.push(`第 ${n} 筆的金額看不懂`)
    else {
      charges.push({
        cardLast4: card,
        cardKind: blank(when!['卡別']),
        mobileLast4: /^\d{4}$/.test(when!['行動卡號後4碼'] ?? '') ? when!['行動卡號後4碼'] : null,
        authorizedOn: day,
        authorizedTime: time,
        region: blank(when!['消費地區']),
        ...money,
        merchant: blank(what['商店名稱']),
        category: blank(what['消費類別']),
      })
    }
    when = null
  }

  if (charges.length === 0 && problems.length === 0) problems.push('信裡找不到消費的表格')
  return { charges, problems }
}
