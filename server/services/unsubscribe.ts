import type { AppEnv } from '../utils/env'
import type { DbOrTx } from '../utils/db'
import { sealJson, unsealJson } from '../utils/crypto'
import { recordMarketingConsent, canSendMarketing } from './consent'

interface UnsubscribePayload {
  /** purpose: only valid for marketing-email preferences, nothing else. */
  p: 'mkt-unsub'
  e: string
  /** issued at (seconds) */
  i: number
}

/** Tokens stay valid for a year: people click unsubscribe links in old emails. */
const TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 365

export async function createUnsubscribeToken(env: AppEnv, email: string): Promise<string> {
  const payload: UnsubscribePayload = { p: 'mkt-unsub', e: email.toLowerCase(), i: Math.floor(Date.now() / 1000) }
  return sealJson(env.UNSUBSCRIBE_TOKEN_SECRET, payload)
}

export async function readUnsubscribeToken(env: AppEnv, token: string): Promise<string | null> {
  const payload = await unsealJson<UnsubscribePayload>(env.UNSUBSCRIBE_TOKEN_SECRET, token)
  if (!payload || payload.p !== 'mkt-unsub' || typeof payload.e !== 'string') return null
  if (Date.now() / 1000 - payload.i > TOKEN_MAX_AGE_SECONDS) return null
  return payload.e
}

export async function unsubscribeUrl(env: AppEnv, email: string) {
  const token = await createUnsubscribeToken(env, email)
  return {
    pageUrl: `${env.NUXT_PUBLIC_SITE_URL}/unsubscribe?token=${token}`,
    oneClickUrl: `${env.NUXT_PUBLIC_SITE_URL}/api/unsubscribe/one-click?token=${token}`,
  }
}

/**
 * Applies an unsubscribe/resubscribe from a link. Responds the same way whether or not the address
 * had ever subscribed, so the page can't be used to discover emails.
 */
export async function applyUnsubscribeToken(db: DbOrTx, env: AppEnv, token: string, action: 'unsubscribe' | 'resubscribe', source: 'unsubscribe_link' | 'one_click'): Promise<boolean> {
  const email = await readUnsubscribeToken(env, token)
  if (!email) return false
  const subscribed = await canSendMarketing(db, email)
  const wantSubscribed = action === 'resubscribe'
  if (subscribed !== wantSubscribed) await recordMarketingConsent(db, { email, granted: wantSubscribed, source })
  return true
}
