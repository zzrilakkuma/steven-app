import { existsSync } from 'node:fs'
import { desc, eq } from 'drizzle-orm'
import * as webpush from 'web-push'
import { createDb } from '@/db/client'
import { crawlRuns } from '@/db/schema'
import { BlockedError, politeFetcher, type Fetcher } from '@/lib/591/search'
import { ranTooRecently } from '@/lib/crawl/minInterval'
import { runCrawl } from '@/lib/crawl/runCrawl'
import { sendPushes, type SendFn } from '@/lib/notify/send'

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

const fetchOnce: Fetcher = async (url) => {
  const res = await fetch(url, {
    headers: { 'user-agent': UA, 'accept-language': 'zh-TW,zh;q=0.9' },
    signal: AbortSignal.timeout(20_000),
  })
  return { status: res.status, body: await res.text() }
}

// A dropped connection ("fetch failed") is a network blip, not a block: retry once
// after 5 s so it doesn't count toward runCrawl's repeated-detail-failure stop.
const realFetch: Fetcher = async (url) => {
  try {
    return await fetchOnce(url)
  } catch {
    await sleep(5_000)
    return fetchOnce(url)
  }
}

function realSend(): SendFn | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return null
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
  return async (sub, payload) => {
    try {
      const r = await webpush.sendNotification(sub, payload)
      return { statusCode: r.statusCode }
    } catch (e) {
      const statusCode = (e as { statusCode?: number }).statusCode
      throw statusCode ? { statusCode } : e
    }
  }
}

async function main(): Promise<number> {
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const db = createDb(url)
  try {
    const [last] = await db.select({ startedAt: crawlRuns.startedAt }).from(crawlRuns).orderBy(desc(crawlRuns.startedAt)).limit(1)
    if (ranTooRecently(last?.startedAt ?? null, new Date())) {
      console.log(`crawl skipped: last run started at ${last.startedAt.toISOString()}`)
      return 0
    }
    const result = await runCrawl({ db, fetchHtml: politeFetcher(realFetch, sleep, Math.random), now: () => new Date() })
    let pushed = 0
    const send = realSend()
    if (result.pushes.length > 0) {
      if (send) pushed = (await sendPushes(db, result.pushes, send, new Date())).sent
      else console.log('VAPID not configured; pushes kept for later')
    }
    // runCrawl 寫入的是規劃數；這裡改寫成實際送出的數量（沒設 VAPID 就是 0）
    await db.update(crawlRuns).set({ pushedCount: pushed }).where(eq(crawlRuns.id, result.runId))
    const [run] = await db.select().from(crawlRuns).where(eq(crawlRuns.id, result.runId))
    console.log(
      `crawl status=${result.status} seen=${run.seen} new=${run.newCount} matched=${run.matchedCount} pushed=${pushed}`,
    )
    if (run.error) console.log(run.error.split('\n').map((l) => l.slice(0, 300)).join('\n'))
    if (result.status === 'blocked') console.warn('WARNING: 591 blocked this run')
    return result.status === 'error' ? 1 : 0
  } finally {
    await db.$client.end()
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(
      e instanceof BlockedError ? `blocked: ${e.message}` : e instanceof Error ? `${e.name}: ${e.message}` : 'unknown error',
    )
    process.exit(1)
  },
)
