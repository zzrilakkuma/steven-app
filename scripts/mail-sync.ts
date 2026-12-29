// 到信箱讀國泰的消費通知信，由 crawl workflow 每小時跑：npm run mail-sync
// 重看某一天之後的信（解析修好之後補讀）：npm run mail-sync -- --since 2026-12-01
// 這個 repo 是公開的，Actions 的紀錄任何人都看得到：這裡只印筆數，不印店名、金額或信的內容。
import { existsSync } from 'node:fs'
import { eq } from 'drizzle-orm'
import { createDb } from '@/db/client'
import { mailSync } from '@/db/schema'
import type { Http } from '@/lib/mail/microsoft'
import { syncCharges } from '@/lib/mail/sync'

const STALE_MS = 24 * 3600_000

const http: Http = async (url, init) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  return { status: res.status, json: () => res.json() }
}

function sinceArg(): Date | undefined {
  const i = process.argv.indexOf('--since')
  if (i < 0) return undefined
  const raw = process.argv[i + 1] ?? ''
  const d = new Date(`${raw}T00:00:00+08:00`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(d.getTime())) throw new Error('--since 要寫成 YYYY-MM-DD')
  return d
}

async function main(): Promise<number> {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const clientId = process.env.MS_CLIENT_ID
  const key = process.env.MAIL_TOKEN_KEY
  if (!clientId || !key) {
    console.log('mail sync: MS_CLIENT_ID / MAIL_TOKEN_KEY not configured')
    return 0
  }
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const db = createDb(url)
  try {
    const now = new Date()
    const result = await syncCharges({ db, http, clientId, key, now, since: sinceArg() })
    if (result.status === 'not connected') {
      console.log('mail sync: mailbox not connected (npm run mail-connect)')
      return 0
    }
    if (result.status === 'ok') {
      console.log(`mail sync: ok mails=${result.mails} charges=${result.charges} unreadable=${result.unreadable}`)
      return 0
    }
    console.log(`mail sync: ${result.status} ${result.message}`)
    if (result.status === 'auth') {
      console.warn('WARNING: the mailbox connection has to be made again (npm run mail-connect)')
      return 1
    }
    // 偶爾一次連不上不算失敗；超過一天都沒成功才讓這一步變紅
    const [state] = await db.select({ lastOkAt: mailSync.lastOkAt, connectedAt: mailSync.connectedAt }).from(mailSync).where(eq(mailSync.id, 1))
    return now.getTime() - (state.lastOkAt ?? state.connectedAt).getTime() > STALE_MS ? 1 : 0
  } finally {
    await db.$client.end()
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? `${e.name}: ${e.message}` : 'unknown error')
    process.exit(1)
  },
)
