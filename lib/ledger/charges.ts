import { and, count, eq, gte, isNotNull, lt, max, min } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerChargeMails, ledgerCharges, mailSync } from '@/db/schema'
import { shiftMonth, type ChargeRow, type MailState } from './chargesView'

// 「消費」畫面讀的資料。只讀：刷卡都是 lib/mail/sync.ts 從通知信寫進來的。

export type ChargesData = {
  rows: ChargeRow[]
  mail: MailState
  /** 有刷卡紀錄的最早和最晚月份（'YYYY-MM-01'），用來決定能不能往前、往後翻 */
  firstMonth: string | null
  lastMonth: string | null
}

const monthOf = (day: string | null) => (day ? `${day.slice(0, 7)}-01` : null)

export async function loadCharges(db: Db, month: string): Promise<ChargesData> {
  const next = shiftMonth(month, 1)
  // 通知信隔天才寄：月底那幾筆的信會在下個月初收到（最遲次兩個工作日，多留幾天）
  const mailFrom = new Date(`${month}T00:00:00+08:00`)
  const mailTo = new Date(new Date(`${next}T00:00:00+08:00`).getTime() + 5 * 24 * 3600_000)

  const [rows, [state], [bounds], [unreadable]] = await Promise.all([
    db
      .select({
        id: ledgerCharges.id,
        authorizedOn: ledgerCharges.authorizedOn,
        authorizedTime: ledgerCharges.authorizedTime,
        currency: ledgerCharges.currency,
        amount: ledgerCharges.amount,
        merchant: ledgerCharges.merchant,
        category: ledgerCharges.category,
        region: ledgerCharges.region,
        cardLast4: ledgerCharges.cardLast4,
      })
      .from(ledgerCharges)
      .where(and(gte(ledgerCharges.authorizedOn, month), lt(ledgerCharges.authorizedOn, next))),
    db.select({ lastStatus: mailSync.lastStatus }).from(mailSync).where(eq(mailSync.id, 1)),
    db.select({ first: min(ledgerCharges.authorizedOn), last: max(ledgerCharges.authorizedOn) }).from(ledgerCharges),
    db
      .select({ n: count() })
      .from(ledgerChargeMails)
      .where(and(isNotNull(ledgerChargeMails.error), gte(ledgerChargeMails.receivedAt, mailFrom), lt(ledgerChargeMails.receivedAt, mailTo))),
  ])

  return {
    rows,
    mail: { connected: !!state, lastStatus: state?.lastStatus ?? null, unreadable: unreadable?.n ?? 0 },
    firstMonth: monthOf(bounds?.first ?? null),
    lastMonth: monthOf(bounds?.last ?? null),
  }
}

