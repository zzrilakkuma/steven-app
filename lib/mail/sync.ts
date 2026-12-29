import { and, eq, inArray } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerChargeMails, ledgerCharges, mailSync } from '@/db/schema'
import { isCathayChargeMail, parseCathayMail } from './cathayMail'
import { listMailSince, MailAuthError, mailHtml, refreshTokens, type Http, type MailSummary } from './microsoft'
import { open, seal } from './secretBox'

// 每小時跑一次（scripts/mail-sync.ts）：到信箱找國泰的消費通知信，把還沒讀過的每一筆寫進 ledger_charges。
// 只開國泰那個寄件網域的信的內文；其他信只看得到寄件人、主旨和時間，而且不存。

/** 第一次同步往回看幾天。 */
export const FIRST_SYNC_DAYS = 62
const DAY_MS = 24 * 3600_000

export type SyncResult =
  | { status: 'not connected' }
  | { status: 'ok'; mails: number; charges: number; unreadable: number }
  | { status: 'auth' | 'error'; message: string }

export type SyncDeps = {
  db: Db
  http: Http
  clientId: string
  /** MAIL_TOKEN_KEY */
  key: string | undefined
  now: Date
  /** 從這個時間重看一次（修好解析之後補讀）；沒給就接著上次。 */
  since?: Date
}

const short = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300)

export async function syncCharges({ db, http, clientId, key, now, since }: SyncDeps): Promise<SyncResult> {
  const [state] = await db.select().from(mailSync).where(eq(mailSync.id, 1))
  if (!state) return { status: 'not connected' }

  const fail = async (status: 'auth' | 'error', e: unknown): Promise<SyncResult> => {
    const message = short(e)
    await db.update(mailSync).set({ lastRunAt: now, lastStatus: status, lastError: message }).where(eq(mailSync.id, 1))
    return { status, message }
  }

  let accessToken: string
  try {
    let stored: string
    try {
      stored = open(state.refreshToken, key)
    } catch {
      // 金鑰換過或資料壞了：重試不會好，要重新連
      return fail('auth', new Error('存起來的授權解不開（MAIL_TOKEN_KEY 跟連線時的不一樣？）'))
    }
    const tokens = await refreshTokens(http, clientId, stored)
    // 先存新的 refresh token，後面讀信失敗也不會弄丟
    await db.update(mailSync).set({ refreshToken: seal(tokens.refreshToken, key) }).where(eq(mailSync.id, 1))
    accessToken = tokens.accessToken
  } catch (e) {
    return fail(e instanceof MailAuthError ? 'auth' : 'error', e)
  }

  try {
    const from = since ?? state.syncedThrough ?? new Date(now.getTime() - FIRST_SYNC_DAYS * DAY_MS)
    let through = state.syncedThrough
    const found: MailSummary[] = []
    for await (const mail of listMailSince(http, accessToken, from)) {
      if (!through || mail.receivedAt > through) through = mail.receivedAt
      if (isCathayChargeMail(mail.from, mail.subject)) found.push(mail)
    }

    // 讀過而且讀得懂的不再讀；上次讀不懂的再試一次
    const known = found.length
      ? await db.select({ messageId: ledgerChargeMails.messageId, error: ledgerChargeMails.error }).from(ledgerChargeMails).where(inArray(ledgerChargeMails.messageId, found.map((m) => m.messageId)))
      : []
    const done = new Set(known.filter((k) => k.error === null).map((k) => k.messageId))

    let mails = 0
    let charges = 0
    let unreadable = 0
    for (const mail of found) {
      if (done.has(mail.messageId)) continue
      const parsed = parseCathayMail(await mailHtml(http, accessToken, mail.id))
      const error = parsed.problems.length ? parsed.problems.join('；').slice(0, 300) : null
      await db.transaction(async (tx) => {
        await tx
          .insert(ledgerChargeMails)
          .values({ messageId: mail.messageId, source: 'cathay', receivedAt: mail.receivedAt, chargeCount: parsed.charges.length, error })
          .onConflictDoUpdate({ target: ledgerChargeMails.messageId, set: { chargeCount: parsed.charges.length, error } })
        // 重讀的信整封換掉：讀懂的筆數變了，位置也會跟著變
        await tx.delete(ledgerCharges).where(and(eq(ledgerCharges.source, 'cathay'), eq(ledgerCharges.messageId, mail.messageId)))
        if (parsed.charges.length === 0) return
        await tx.insert(ledgerCharges).values(parsed.charges.map((c, position) => ({ ...c, source: 'cathay' as const, messageId: mail.messageId, position })))
      })
      charges += parsed.charges.length
      mails++
      if (error) unreadable++
      done.add(mail.messageId)
    }

    await db.update(mailSync).set({ syncedThrough: through, lastRunAt: now, lastOkAt: now, lastStatus: 'ok', lastError: null }).where(eq(mailSync.id, 1))
    return { status: 'ok', mails, charges, unreadable }
  } catch (e) {
    return fail(e instanceof MailAuthError ? 'auth' : 'error', e)
  }
}

/** 連上信箱（或重新連）：存加密過的 refresh token。之前同步到哪裡留著。 */
export async function saveConnection(db: Db, refreshToken: string, key: string | undefined, now: Date): Promise<void> {
  const sealed = seal(refreshToken, key)
  await db
    .insert(mailSync)
    .values({ id: 1, refreshToken: sealed, connectedAt: now })
    .onConflictDoUpdate({ target: mailSync.id, set: { refreshToken: sealed, connectedAt: now, lastStatus: null, lastError: null } })
}
