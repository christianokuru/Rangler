import type { H3Event } from 'h3'
import { sql } from 'drizzle-orm'
import { useDb } from './db'
import { useEnv } from './env'
import { AppError } from './errors'
import { hmacHex } from './crypto'

export function clientIp(event: H3Event): string {
  return getRequestHeader(event, 'cf-connecting-ip') ?? getRequestIP(event, { xForwardedFor: false }) ?? 'unknown'
}

/**
 * Fixed-window limiter stored in Postgres (one atomic upsert per call), shared by every Worker isolate.
 * Keys use a keyed hash of the IP so raw addresses aren't stored.
 */
export async function rateLimit(event: H3Event, name: string, opts: { max: number, windowSeconds: number, key?: string }) {
  const env = useEnv(event)
  const subject = opts.key ?? clientIp(event)
  const key = `app:${name}:${(await hmacHex(env.BETTER_AUTH_SECRET, `rl:${subject}`)).slice(0, 32)}`
  const now = Date.now()
  const windowStart = now - opts.windowSeconds * 1000
  const result = await useDb(event).execute<{ count: number, last_request: string }>(sql`
    INSERT INTO rate_limit (id, key, count, last_request) VALUES (${crypto.randomUUID()}, ${key}, 1, ${now})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limit.last_request < ${windowStart} THEN 1 ELSE rate_limit.count + 1 END,
      last_request = CASE WHEN rate_limit.last_request < ${windowStart} THEN ${now} ELSE rate_limit.last_request END
    RETURNING count, last_request`)
  const row = result.rows[0]
  if (row && row.count > opts.max) {
    const retryAfter = Math.max(1, Math.ceil((Number(row.last_request) + opts.windowSeconds * 1000 - now) / 1000))
    setResponseHeader(event, 'Retry-After', retryAfter)
    const wait = retryAfter >= 60 ? `${Math.ceil(retryAfter / 60)} minute${retryAfter >= 120 ? 's' : ''}` : `${retryAfter} seconds`
    throw new AppError('RATE_LIMITED', `Too many attempts. Please try again in ${wait}.`, { retryAfter })
  }
}
