/**
 * Wipes every app table and re-seeds. For the demo database and for ringler_test before e2e runs.
 *   npm run db:reset -- "<database url>"      (defaults to DATABASE_URL)
 * Refuses anything that isn't the demo (`ringler`) or a `_test` database.
 */
import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { sql } from 'drizzle-orm'
import { createNodeDb } from './lib/node-db'

const url = process.argv[2] || process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')
const name = new URL(url).pathname.slice(1)
if (name !== 'ringler' && !name.endsWith('_test')) throw new Error(`Refusing to reset database "${name}"`)

const { db, close } = await createNodeDb(url)
try {
  const tables = await db.execute<{ t: string }>(sql`select quote_ident(tablename) as t from pg_tables where schemaname = 'public'`)
  await db.execute(sql.raw(`TRUNCATE ${tables.rows.map(r => r.t).join(', ')} RESTART IDENTITY CASCADE`))
}
finally {
  await close()
}
execFileSync('npx', ['tsx', 'scripts/seed.ts'], { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url } })
console.log(`Reset and re-seeded "${name}"`)
