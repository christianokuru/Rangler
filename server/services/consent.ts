import { and, desc, eq } from 'drizzle-orm'
import { consents } from '../db/schema'
import type { DbOrTx } from '../utils/db'

export const MARKETING_PURPOSE = 'marketing_email'
export type ConsentSource = 'checkout' | 'account' | 'unsubscribe_link' | 'one_click' | 'signup'

/**
 * The single gate for every marketing email. Consent is the latest row for the email; no row means no.
 * Called again at send time, so an unsubscribe stops anything already queued.
 */
export async function canSendMarketing(db: DbOrTx, email: string): Promise<boolean> {
  const [latest] = await db.select({ granted: consents.granted }).from(consents)
    .where(and(eq(consents.email, email.toLowerCase()), eq(consents.purpose, MARKETING_PURPOSE)))
    .orderBy(desc(consents.createdAt), desc(consents.id))
    .limit(1)
  return latest?.granted === true
}

export async function recordMarketingConsent(db: DbOrTx, input: { email: string, userId?: string | null, granted: boolean, source: ConsentSource }) {
  await db.insert(consents).values({
    email: input.email.toLowerCase(),
    userId: input.userId ?? null,
    purpose: MARKETING_PURPOSE,
    granted: input.granted,
    source: input.source,
  })
}
