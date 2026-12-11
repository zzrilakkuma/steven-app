import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

export function createDb(url: string) {
  // prepare: false — Neon's pooled DATABASE_URL goes through PgBouncer (transaction mode),
  // which does not support named prepared statements.
  return drizzle(postgres(url, { prepare: false }), { schema })
}

export type Db = ReturnType<typeof createDb>
