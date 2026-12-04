import { and, eq, lte, sql } from 'drizzle-orm'
import { emailOutbox } from '../db/schema'
import type { DbOrTx } from '../utils/db'
import type { AppEnv } from '../utils/env'
import { canSendMarketing } from './consent'
import type { RenderedEmail } from './email-templates'

export const MAX_EMAIL_ATTEMPTS = 6

export interface QueueEmailInput {
  to: string
  kind: 'transactional' | 'marketing'
  template: string
  email: RenderedEmail
  headers?: Record<string, string>
  /** Prevents duplicates (e.g. one confirmation per order). */
  dedupeKey?: string
  sendAfter?: Date
}

/** Puts an email in the outbox. Returns its id, or null if an email with the same dedupe key exists. */
export async function queueEmail(db: DbOrTx, input: QueueEmailInput): Promise<string | null> {
  const [row] = await db.insert(emailOutbox).values({
    toEmail: input.to.toLowerCase(),
    kind: input.kind,
    template: input.template,
    subject: input.email.subject,
    html: input.email.html,
    textBody: input.email.text,
    headers: input.headers ?? {},
    dedupeKey: input.dedupeKey,
    sendAfter: input.sendAfter ?? new Date(),
  }).onConflictDoNothing({ target: emailOutbox.dedupeKey }).returning({ id: emailOutbox.id })
  return row?.id ?? null
}

export type DeliveryResult = 'sent' | 'retry' | 'failed' | 'cancelled' | 'skipped'

async function sendWithResend(env: AppEnv, message: typeof emailOutbox.$inferSelect): Promise<void> {
  const from = message.kind === 'marketing' ? env.EMAIL_MARKETING_FROM : env.EMAIL_FROM
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `outbox-${message.id}`,
    },
    body: JSON.stringify({ from, to: [message.toEmail], subject: message.subject, html: message.html, text: message.textBody, headers: message.headers }),
  })
  if (!res.ok) throw new Error(`Resend responded ${res.status}`)
}

/**
 * Sends one outbox message. Claims it with a conditional UPDATE so two workers never send the same email.
 * Marketing emails re-check consent here, at send time.
 */
export async function deliverEmail(db: DbOrTx, env: AppEnv, id: string): Promise<DeliveryResult> {
  const [message] = await db.update(emailOutbox)
    .set({ attempts: sql`${emailOutbox.attempts} + 1`, sendAfter: sql`now() + interval '2 minutes'` })
    .where(and(eq(emailOutbox.id, id), eq(emailOutbox.status, 'pending'), lte(emailOutbox.sendAfter, new Date())))
    .returning()
  if (!message) return 'skipped'

  if (message.kind === 'marketing' && !(await canSendMarketing(db, message.toEmail))) {
    await db.update(emailOutbox).set({ status: 'cancelled', lastError: 'No marketing consent at send time' }).where(eq(emailOutbox.id, id))
    return 'cancelled'
  }

  try {
    if (env.RESEND_API_KEY) await sendWithResend(env, message)
    else if (!env.DEV_MAILBOX) throw new Error('No email provider configured (RESEND_API_KEY)')
    // With DEV_MAILBOX the message stays in the outbox and is readable at /dev/mailbox.
    await db.update(emailOutbox).set({ status: 'sent', sentAt: new Date(), lastError: null }).where(eq(emailOutbox.id, id))
    return 'sent'
  }
  catch (error) {
    const giveUp = message.attempts >= MAX_EMAIL_ATTEMPTS
    const backoffMinutes = 2 ** message.attempts
    await db.update(emailOutbox).set({
      status: giveUp ? 'failed' : 'pending',
      lastError: String((error as Error).message).slice(0, 300),
      sendAfter: new Date(Date.now() + backoffMinutes * 60_000),
    }).where(eq(emailOutbox.id, id))
    console.error(`[email] ${message.template} to outbox ${id} failed (attempt ${message.attempts}): ${(error as Error).message}`)
    return giveUp ? 'failed' : 'retry'
  }
}

/** Cron: retries anything due. */
export async function processOutbox(db: DbOrTx, env: AppEnv, limit = 25): Promise<Record<DeliveryResult, number>> {
  const due = await db.select({ id: emailOutbox.id }).from(emailOutbox)
    .where(and(eq(emailOutbox.status, 'pending'), lte(emailOutbox.sendAfter, new Date())))
    .orderBy(emailOutbox.sendAfter)
    .limit(limit)
  const counts: Record<DeliveryResult, number> = { sent: 0, retry: 0, failed: 0, cancelled: 0, skipped: 0 }
  for (const { id } of due) counts[await deliverEmail(db, env, id)]++
  return counts
}
