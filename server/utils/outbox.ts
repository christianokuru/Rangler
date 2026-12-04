import type { H3Event } from 'h3'
import { processOutbox } from '../services/email'

/** Sends queued emails right after a response (the cron job retries anything that fails). */
export async function flushOutbox(event: H3Event) {
  const { db, close } = dbFromEnv(cloudflareEnv(event))
  try {
    await processOutbox(db, useEnv(event), 10)
  }
  catch (error) {
    console.error('[outbox] flush failed', error)
  }
  finally {
    await close()
  }
}
