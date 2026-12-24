import { eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerReminders, ledgerSnapshots } from '@/db/schema'
import type { PushMessage } from '@/lib/notify/plan'
import { sendPushes, type SendFn } from '@/lib/notify/send'
import { isQuiet, taipeiDate, taipeiHour, taipeiMonth } from '@/lib/time'

// 月結提醒：到了平常結帳那天的晚上說一聲，還沒結的話隔天再說一次，然後就安靜。

export type Snapshot = { month: string; closedAt: Date | null }

const REMIND_FROM_HOUR = 20
const RECENT_CLOSES = 6
/** 一次都還沒結過時用的日子：接近月底，後面還留幾天可以結。 */
export const DEFAULT_CLOSE_DAY = 25

const dayOf = (date: string) => Number(date.slice(8, 10))

/**
 * 平常幾號結帳：最近 6 次結帳日的中位數（偶數個取較早的）。
 * 只算在當月裡結的：匯入的舊月份 closedAt 是匯入那一刻，不是真的結帳日。
 */
export function usualCloseDay(snapshots: Snapshot[]): number {
  const days = snapshots
    .flatMap(({ month, closedAt }) => (closedAt && taipeiMonth(closedAt) === month ? [{ month, day: dayOf(taipeiDate(closedAt)) }] : []))
    .sort((a, b) => b.month.localeCompare(a.month))
    .slice(0, RECENT_CLOSES)
    .map((c) => c.day)
    .sort((a, b) => a - b)
  return days.length === 0 ? DEFAULT_CLOSE_DAY : days[Math.floor((days.length - 1) / 2)]
}

/** 這個月提醒的兩天。第一天最晚是月底前一天，隔天那次才不會跑到下個月。 */
export function reminderDays(month: string, closeDay: number): [string, string] {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const first = Math.min(closeDay, lastDay - 1)
  const date = (day: number) => `${month.slice(0, 8)}${String(day).padStart(2, '0')}`
  return [date(first), date(first + 1)]
}

/** 現在該不該提醒：晚上 8 點到靜音前、這個月還沒結、今天是那兩天之一。 */
export function isReminderDue(snapshots: Snapshot[], now: Date): boolean {
  if (taipeiHour(now) < REMIND_FROM_HOUR || isQuiet(now)) return false
  const month = taipeiMonth(now)
  if (snapshots.some((s) => s.month === month && s.closedAt)) return false
  return reminderDays(month, usualCloseDay(snapshots)).includes(taipeiDate(now))
}

export function closeReminder(month: string): PushMessage {
  return {
    title: '該結帳了',
    body: `${Number(month.slice(5, 7))} 月的帳還沒結`,
    url: `/ledger?month=${month.slice(0, 7)}`,
    listingIds: [],
    items: [],
  }
}

export const loadSnapshots = (db: Pick<Db, 'select'>): Promise<Snapshot[]> =>
  db.select({ month: ledgerSnapshots.month, closedAt: ledgerSnapshots.closedAt }).from(ledgerSnapshots)

export type ReminderResult = 'not due' | 'already sent' | 'sent' | 'no device' | 'not delivered'

/** 每小時跑都可以。先佔住今天再送，所以同一天不會送兩次；一台都沒送到就放掉，下個小時再試。 */
export async function remindToClose(db: Db, send: SendFn, now: Date): Promise<ReminderResult> {
  if (!isReminderDue(await loadSnapshots(db), now)) return 'not due'
  const day = taipeiDate(now)
  const claimed = await db.insert(ledgerReminders).values({ day, sentAt: now }).onConflictDoNothing().returning()
  if (claimed.length === 0) return 'already sent'
  const { sent, failed } = await sendPushes(db, [closeReminder(taipeiMonth(now))], send, now)
  if (sent > 0) return 'sent'
  await db.delete(ledgerReminders).where(eq(ledgerReminders.day, day))
  return failed > 0 ? 'not delivered' : 'no device'
}
