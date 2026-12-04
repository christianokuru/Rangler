/**
 * Applies server/db/migrations to DATABASE_URL (or the URL given as the first argument).
 * Same journal as `drizzle-kit migrate`; also works over PG_TRANSPORT=neon-ws.
 *   npm run db:migrate:node
 *   npm run db:migrate:node -- "$TEST_DATABASE_URL"
 */
import 'dotenv/config'
import { createNodeDb } from './lib/node-db'

const url = process.argv[2] || process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

const { db, close, transport } = await createNodeDb(url)
try {
  const migrationsFolder = new URL('../server/db/migrations', import.meta.url).pathname
  const { migrate } = transport === 'neon-ws'
    ? await import('drizzle-orm/neon-serverless/migrator')
    : await import('drizzle-orm/node-postgres/migrator')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await migrate(db as any, { migrationsFolder })
  console.log(`Migrations applied (${transport}) to database "${new URL(url).pathname.slice(1)}"`)
}
finally {
  await close()
}
