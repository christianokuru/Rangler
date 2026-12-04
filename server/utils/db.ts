import type { H3Event } from 'h3'
import pg from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '../db/schema'
import { cloudflareEnv } from './env'

export function createDb(connectionString: string) {
  // A small pool per request (never at module scope): Workers can't share sockets between
  // requests, and Hyperdrive does the real pooling in front of Neon.
  const pool = new pg.Pool({ connectionString, max: 3, connectionTimeoutMillis: 8000 })
  const db = drizzle({ client: pool, schema })
  return { db, close: () => pool.end() }
}

export type Db = ReturnType<typeof createDb>['db']
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type DbOrTx = Db | Tx

export function connectionStringFrom(env: Record<string, unknown>): string {
  const hyperdrive = env.HYPERDRIVE as { connectionString?: string } | undefined
  const url = hyperdrive?.connectionString ?? (env.DATABASE_URL as string | undefined) ?? process.env.DATABASE_URL
  if (!url) throw new Error('No database configured (HYPERDRIVE binding or DATABASE_URL)')
  return url
}

/**
 * Per-event clients. Keyed by the event object, NOT `event.context`: Nitro's internal fetches during SSR
 * share the parent's context, so a context-held pool would be closed by the first sub-request to finish.
 */
const clients = new WeakMap<H3Event, { db: Db, close: () => Promise<void> }>()

/** The request's Drizzle client. Created lazily, closed by the `db-lifecycle` plugin after the response. */
export function useDb(event: H3Event): Db {
  const existing = clients.get(event)
  if (existing) return existing.db
  const created = createDb(connectionStringFrom(cloudflareEnv(event)))
  clients.set(event, created)
  return created.db
}

/** Closes this event's pool, if one was opened. */
export async function closeDb(event: H3Event): Promise<void> {
  const entry = clients.get(event)
  if (!entry) return
  clients.delete(event)
  await entry.close()
}

/** For scheduled tasks and scripts, which have no request. The caller must call `close()`. */
export function dbFromEnv(env: Record<string, unknown>) {
  return createDb(connectionStringFrom(env))
}
