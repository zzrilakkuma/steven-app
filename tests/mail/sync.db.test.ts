import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { asc } from 'drizzle-orm'
import { ledgerChargeMails, ledgerCharges, mailSync } from '@/db/schema'
import { makeKey, open } from '@/lib/mail/secretBox'
import { saveConnection, syncCharges } from '@/lib/mail/sync'
import { freshTestDb } from '../db/setup'
import { CATHAY_FROM, CATHAY_SUBJECT, fakeMicrosoft, type FakeMail } from './helpers'

const fixture = (name: string) => readFileSync(path.resolve(__dirname, '../fixtures/mail', name), 'utf8')
const KEY = makeKey()
const NOW = new Date('2026-12-26T08:00:00Z')

const twoCards: FakeMail = { id: 'm1', subject: CATHAY_SUBJECT, from: CATHAY_FROM, receivedAt: '2026-12-25T07:38:37Z', html: fixture('cathay-two-cards.html') }
const odd: FakeMail = { id: 'm2', subject: CATHAY_SUBJECT, from: CATHAY_FROM, receivedAt: '2026-12-26T07:58:24Z', html: fixture('cathay-odd.html') }
const other: FakeMail = { id: 'x1', subject: '週末特賣', from: 'news@example.com', receivedAt: '2026-12-26T07:59:00Z', html: '<p>不該被打開</p>' }

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const run = (http: ReturnType<typeof fakeMicrosoft>['http'], now = NOW, since?: Date) => syncCharges({ db: ctx.db, http, clientId: 'client', key: KEY, now, since })
const state = async () => (await ctx.db.select().from(mailSync))[0]

describe('syncCharges', () => {
  it('還沒連上信箱：什麼都不做', async () => {
    const ms = fakeMicrosoft([twoCards])
    expect(await run(ms.http)).toEqual({ status: 'not connected' })
    expect(ms.calls.token).toBe(0)
  })

  it('把國泰通知信的每一筆寫進來，只打開國泰的信，並換掉 refresh token', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    const ms = fakeMicrosoft([twoCards, other])
    expect(await run(ms.http)).toEqual({ status: 'ok', mails: 1, charges: 4, unreadable: 0 })

    expect(ms.calls.body).toEqual(['m1'])
    expect(ms.calls.refreshTokensSeen).toEqual(['refresh-0'])
    const s = await state()
    expect(open(s.refreshToken, KEY)).toBe('refresh-1')
    expect(s.refreshToken).not.toContain('refresh-1')
    expect(s.lastStatus).toBe('ok')
    expect(s.syncedThrough?.toISOString()).toBe('2026-12-26T07:59:00.000Z')

    const rows = await ctx.db.select().from(ledgerCharges).orderBy(asc(ledgerCharges.position))
    expect(rows.map((r) => [r.position, r.cardLast4, r.authorizedOn, r.authorizedTime, r.amount, r.merchant])).toEqual([
      [0, '4321', '2026-12-24', '18:05', 449, '假想購物股份有限公司'],
      [1, '4321', '2026-12-24', '20:37', 1300, '虛構交通有限公司'],
      [2, '4321', '2026-12-23', '08:12', 190, null],
      [3, '8765', '2026-12-24', '23:59', 12345, 'SAMPLE STORE & CAFE'],
    ])
    expect(rows[0].messageId).toBe('<m1@example.test>')
  })

  it('再跑一次不會重複，也不再打開讀過的信', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    const ms = fakeMicrosoft([twoCards])
    await run(ms.http)
    expect(await run(ms.http, new Date('2026-12-26T09:00:00Z'))).toEqual({ status: 'ok', mails: 0, charges: 0, unreadable: 0 })
    expect(ms.calls.body).toEqual(['m1'])
    expect(await ctx.db.select().from(ledgerCharges)).toHaveLength(4)
    // 第二次用的是第一次換來的 token
    expect(ms.calls.refreshTokensSeen).toEqual(['refresh-0', 'refresh-1'])
  })

  it('第一次往回看 62 天，之後接著上次；信很多會翻頁', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    const old: FakeMail = { ...twoCards, id: 'old', receivedAt: '2026-10-01T00:00:00Z' }
    const filler: FakeMail[] = Array.from({ length: 5 }, (_, i) => ({ ...other, id: `f${i}`, receivedAt: `2026-12-2${i}T01:00:00Z` }))
    const ms = fakeMicrosoft([old, ...filler, twoCards], { pageSize: 2 })
    expect(await run(ms.http)).toMatchObject({ status: 'ok', mails: 1 })
    expect(ms.calls.list).toBe(3)
    expect(ms.calls.body).toEqual(['m1'])
  })

  it('有幾筆看不懂：看得懂的照收，信記下原因；之後重看會整封換掉', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    const ms = fakeMicrosoft([odd])
    expect(await run(ms.http)).toEqual({ status: 'ok', mails: 1, charges: 2, unreadable: 1 })
    const [mail] = await ctx.db.select().from(ledgerChargeMails)
    expect(mail.error).toBe('第 2 筆的授權日期或時間看不懂；第 3 筆的金額看不懂')
    expect(mail.chargeCount).toBe(2)

    // 假裝銀行（或解析）修好了：同一封信現在四筆都讀得懂
    odd.html = fixture('cathay-odd.html').replace('25:00', '09:30').replace('一百元', 'NT$100')
    expect(await run(ms.http, NOW, new Date('2026-12-01T00:00:00Z'))).toEqual({ status: 'ok', mails: 1, charges: 4, unreadable: 0 })
    const rows = await ctx.db.select().from(ledgerCharges).orderBy(asc(ledgerCharges.position))
    expect(rows.map((r) => [r.position, r.authorizedTime, r.amount])).toEqual([
      [0, '09:00', 13],
      [1, '09:30', 100],
      [2, '10:00', 100],
      [3, '11:00', 60],
    ])
    expect((await ctx.db.select().from(ledgerChargeMails))[0].error).toBeNull()
    odd.html = fixture('cathay-odd.html')
  })

  it('授權過期：記成 auth，不動原本的 token 和同步位置', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    const before = await state()
    const ms = fakeMicrosoft([twoCards], { tokenError: { status: 400, error: 'invalid_grant' } })
    expect(await run(ms.http)).toEqual({ status: 'auth', message: 'Microsoft 登入：invalid_grant AADSTS70000: 假的錯誤' })
    const s = await state()
    expect(s.lastStatus).toBe('auth')
    expect(s.refreshToken).toBe(before.refreshToken)
    expect(s.lastOkAt).toBeNull()
  })

  it('Graph 暫時壞掉：記成 error，新的 token 已經存好，下次從同一個地方再來', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    expect(await run(fakeMicrosoft([twoCards], { graphStatus: 503 }).http)).toEqual({ status: 'error', message: 'Graph：HTTP 503 ServiceUnavailable' })
    const s = await state()
    expect(s.lastStatus).toBe('error')
    expect(s.syncedThrough).toBeNull()
    expect(open(s.refreshToken, KEY)).toBe('refresh-1')
    expect(await run(fakeMicrosoft([twoCards]).http)).toMatchObject({ status: 'ok', charges: 4 })
    expect((await state()).lastError).toBeNull()
  })

  it('金鑰換過：解不開，要重新連，不去敲 Microsoft', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    const ms = fakeMicrosoft([twoCards])
    expect(await syncCharges({ db: ctx.db, http: ms.http, clientId: 'client', key: makeKey(), now: NOW })).toMatchObject({ status: 'auth' })
    expect(ms.calls.token).toBe(0)
  })

  it('登入端點暫時壞掉不算授權過期', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    expect(await run(fakeMicrosoft([], { tokenError: { status: 503, error: 'temporarily_unavailable' } }).http)).toMatchObject({ status: 'error' })
  })

  it('重新連線留著同步到哪裡', async () => {
    await saveConnection(ctx.db, 'refresh-0', KEY, NOW)
    await run(fakeMicrosoft([twoCards]).http)
    await saveConnection(ctx.db, 'refresh-new', KEY, new Date('2026-12-27T00:00:00Z'))
    const s = await state()
    expect(open(s.refreshToken, KEY)).toBe('refresh-new')
    expect(s.syncedThrough?.toISOString()).toBe('2026-12-25T07:38:37.000Z')
    expect(s.lastStatus).toBeNull()
  })
})
