import { existsSync } from 'node:fs'
import path from 'node:path'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from '@/db/schema'

const ENV_LOCAL = path.resolve(__dirname, '../../.env.local')

export function assertTestDatabaseUrl(url: string | undefined, prodUrl?: string): string {
  if (!url) throw new Error('DATABASE_URL_TEST is not set')
  if (prodUrl && url === prodUrl) throw new Error('DATABASE_URL_TEST must not equal DATABASE_URL')
  let name: string
  try {
    name = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''
  } catch {
    throw new Error('DATABASE_URL_TEST is not a valid URL')
  }
  if (!name.includes('test')) {
    throw new Error(`DATABASE_URL_TEST database name "${name}" must contain "test"`)
  }
  return url
}

export async function freshTestDb() {
  if (!process.env.DATABASE_URL_TEST && existsSync(ENV_LOCAL)) {
    process.loadEnvFile(ENV_LOCAL)
  }
  const url = assertTestDatabaseUrl(process.env.DATABASE_URL_TEST, process.env.DATABASE_URL)
  const client = postgres(url, { max: 1, onnotice: () => {} })
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: path.resolve(__dirname, '../../drizzle') })
  await db.execute(
    sql`TRUNCATE places, listings, price_history, listing_marks, seen_places, push_subscriptions, passkeys, crawl_runs, settings, ledger_accounts, ledger_snapshots, ledger_balances, ledger_recurring, ledger_reminders, ledger_charges, ledger_charge_mails, ledger_merchant_categories, mail_sync RESTART IDENTITY CASCADE`,
  )
  await db.insert(schema.settings).values({ id: 1 })
  return { db, close: () => client.end() }
}
