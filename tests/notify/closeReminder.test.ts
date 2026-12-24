import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { ledgerReminders, ledgerSnapshots, pushSubscriptions } from '@/db/schema'
import type { Db } from '@/db/client'
import { closeMonth, restoreClosed } from '@/lib/ledger/month'
import { DEFAULT_CLOSE_DAY, isReminderDue, remindToClose, reminderDays, usualCloseDay, type Snapshot } from '@/lib/notify/closeReminder'

/** 台北時間 → Date */
const at = (day: string, time = '20:10') => new Date(`${day}T${time}:00+08:00`)
const closed = (day: string, time?: string): Snapshot => ({ month: `${day.slice(0, 7)}-01`, closedAt: at(day, time) })

describe('usualCloseDay', () => {
  it('取結帳日的中位數，偶數個取較早的', () => {
    expect(usualCloseDay([closed('2026-10-05'), closed('2026-11-20'), closed('2026-12-22')])).toBe(20)
    expect(usualCloseDay([closed('2026-11-20'), closed('2026-12-22')])).toBe(20)
    expect(usualCloseDay([closed('2026-12-18')])).toBe(18)
  })
  it('只看最近 6 次，不管傳進來的順序', () => {
    const old = ['2026-01-02', '2026-02-02', '2026-03-02', '2026-04-02', '2026-05-02', '2026-06-02', '2026-07-02'].map((d) => closed(d))
    const recent = ['2026-08-21', '2026-09-21', '2026-10-21', '2026-11-21', '2026-12-21', '2027-01-21'].map((d) => closed(d))
    expect(usualCloseDay([...recent, ...old])).toBe(21)
  })
  it('不算匯入的月份（結帳時間不在那個月裡）和還沒結的', () => {
    const imported = ['2026-05-01', '2026-06-01', '2026-10-01'].map((month) => ({ month, closedAt: at('2026-12-15', '15:36') }))
    expect(usualCloseDay([...imported, closed('2026-12-18'), { month: '2027-01-01', closedAt: null }])).toBe(18)
    expect(usualCloseDay(imported)).toBe(DEFAULT_CLOSE_DAY)
  })
  it('日期照台北時間算', () => {
    expect(usualCloseDay([closed('2026-12-19', '00:30')])).toBe(19)
    expect(usualCloseDay([closed('2026-12-01', '00:30')])).toBe(1)
  })
  it('沒有歷史用預設', () => expect(usualCloseDay([])).toBe(DEFAULT_CLOSE_DAY))
})

describe('reminderDays', () => {
  it('結帳日和隔天', () => expect(reminderDays('2027-01-01', 18)).toEqual(['2027-01-18', '2027-01-19']))
  it('月底結帳的，兩次都留在當月', () => {
    expect(reminderDays('2027-02-01', 31)).toEqual(['2027-02-27', '2027-02-28'])
    expect(reminderDays('2028-02-01', 29)).toEqual(['2028-02-28', '2028-02-29'])
    expect(reminderDays('2026-12-01', 31)).toEqual(['2026-12-30', '2026-12-31'])
  })
})

describe('isReminderDue', () => {
  const history = [closed('2026-12-18')]
  it('只在那兩天的 20:00–22:59', () => {
    expect(isReminderDue(history, at('2027-01-18', '19:59'))).toBe(false)
    expect(isReminderDue(history, at('2027-01-18', '20:00'))).toBe(true)
    expect(isReminderDue(history, at('2027-01-18', '22:59'))).toBe(true)
    expect(isReminderDue(history, at('2027-01-18', '23:00'))).toBe(false)
    expect(isReminderDue(history, at('2027-01-17'))).toBe(false)
    expect(isReminderDue(history, at('2027-01-19'))).toBe(true)
    expect(isReminderDue(history, at('2027-01-20'))).toBe(false)
  })
  it('當月結了就不提醒；上個月沒結不影響', () => {
    expect(isReminderDue([...history, closed('2027-01-03')], at('2027-01-18'))).toBe(false)
    expect(isReminderDue([...history, { month: '2027-01-01', closedAt: null }], at('2027-02-18'))).toBe(true)
  })
})

describe('remindToClose', () => {
  let ctx: Awaited<ReturnType<typeof freshTestDb>>
  let db: Db
  let payloads: string[]
  const ok = async (_s: unknown, p: string) => {
    payloads.push(p)
    return { statusCode: 201 }
  }
  beforeEach(async () => {
    if (ctx) await ctx.close()
    ctx = await freshTestDb()
    db = ctx.db as unknown as Db
    payloads = []
    await db.insert(ledgerSnapshots).values(closed('2026-12-18'))
    await db.insert(pushSubscriptions).values({ endpoint: 'https://push/a', p256dh: 'p', auth: 'a' })
  })
  afterAll(async () => {
    if (ctx) await ctx.close()
  })

  it('一個月從頭跑到尾：當天一則、隔天一則，之後不再發', async () => {
    const days: string[] = []
    for (let d = 1; d <= 31; d++) {
      const day = `2027-01-${String(d).padStart(2, '0')}`
      for (let h = 0; h < 24; h++) {
        if ((await remindToClose(db, ok, at(day, `${String(h).padStart(2, '0')}:07`))) === 'sent') days.push(`${day} ${h}`)
      }
    }
    expect(days).toEqual(['2027-01-18 20', '2027-01-19 20'])
    expect(payloads.map((p) => JSON.parse(p))).toEqual(
      Array(2).fill({ title: '該結帳了', body: '1 月的帳還沒結', url: '/ledger?month=2027-01' }),
    )
  })

  it('同時跑兩次也只送一則', async () => {
    const results = await Promise.all([remindToClose(db, ok, at('2027-01-18')), remindToClose(db, ok, at('2027-01-18'))])
    expect(results.sort()).toEqual(['already sent', 'sent'])
    expect(payloads).toHaveLength(1)
  })

  it('第一則之後結了帳，隔天就不發；復原結帳才會再發', async () => {
    expect(await remindToClose(db, ok, at('2027-01-18'))).toBe('sent')
    await closeMonth(db, '2027-01-01', at('2027-01-18', '21:00'))
    expect(await remindToClose(db, ok, at('2027-01-19'))).toBe('not due')
    await restoreClosed(db, '2027-01-01', null)
    expect(await remindToClose(db, ok, at('2027-01-19'))).toBe('sent')
  })

  it('沒送到就不記，下個小時再試；通知關著也一樣', async () => {
    expect(await remindToClose(db, async () => ({ statusCode: 500 }), at('2027-01-18', '20:07'))).toBe('not delivered')
    expect(await db.select().from(ledgerReminders)).toEqual([])
    expect(await remindToClose(db, ok, at('2027-01-18', '21:07'))).toBe('sent')
    await db.delete(pushSubscriptions)
    expect(await remindToClose(db, ok, at('2027-01-19'))).toBe('no device')
  })
})
