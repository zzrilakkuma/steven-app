import { existsSync } from 'node:fs'
import path from 'node:path'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import * as schema from '@/db/schema'

export async function freshTestDb() {
  if (!process.env.DATABASE_URL_TEST && existsSync('.env.local')) {
    process.loadEnvFile('.env.local')
  }
  const url = process.env.DATABASE_URL_TEST
  if (!url) throw new Error('DATABASE_URL_TEST is not set')
  const client = postgres(url, { max: 1, onnotice: () => {} })
  const db = drizzle(client, { schema })
  await migrate(db, { migrationsFolder: path.resolve(__dirname, '../../drizzle') })
  await db.execute(
    sql`TRUNCATE places, listings, price_history, listing_marks, push_subscriptions, crawl_runs, settings RESTART IDENTITY CASCADE`,
  )
  await db.insert(schema.settings).values({ id: 1 })
  return { db, close: () => client.end() }
}
