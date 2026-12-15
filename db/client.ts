import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema'

export function createDb(url: string) {
  // prepare: false — Neon's pooled DATABASE_URL goes through PgBouncer (transaction mode),
  // which does not support named prepared statements.
  // max / idle_timeout — on Vercel each function instance keeps its own connections; a small cap plus a
  // short idle timeout means we never reuse one the pooler already dropped (that fails the first query).
  return drizzle(postgres(url, { prepare: false, max: 5, idle_timeout: 20 }), { schema })
}

export type Db = ReturnType<typeof createDb>
