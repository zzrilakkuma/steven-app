import { desc, eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { crawlRuns, settings } from '@/db/schema'

export type Settings = { searchPaused: boolean; quietStart: number; quietEnd: number }

const DEFAULTS: Settings = { searchPaused: false, quietStart: 23, quietEnd: 8 }

/** settings 只有 id=1 一列；還沒有列時回預設值（與 schema default 相同）。 */
export async function getSettings(db: Db): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1))
  return row ? { searchPaused: row.searchPaused, quietStart: row.quietStart, quietEnd: row.quietEnd } : DEFAULTS
}

export async function setSearchPaused(db: Db, paused: boolean): Promise<void> {
  await db
    .insert(settings)
    .values({ id: 1, searchPaused: paused })
    .onConflictDoUpdate({ target: settings.id, set: { searchPaused: paused } })
}

export type LastCrawl = { at: Date; result: 'ok' | 'failed' | 'paused' }

/** 最新一次抓取（含暫停），給設定頁「上次抓 591」。 */
export async function lastCrawl(db: Db): Promise<LastCrawl | null> {
  const [run] = await db.select().from(crawlRuns).orderBy(desc(crawlRuns.startedAt), desc(crawlRuns.id)).limit(1)
  if (!run) return null
  const result = run.status === 'ok' ? 'ok' : run.status === 'paused' ? 'paused' : 'failed'
  return { at: run.finishedAt ?? run.startedAt, result }
}
