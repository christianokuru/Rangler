import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import * as schema from '../../server/db/schema'
import { canSendMarketing, recordMarketingConsent } from '../../server/services/consent'
import { deliverEmail, queueEmail } from '../../server/services/email'
import { applyUnsubscribeToken, createUnsubscribeToken } from '../../server/services/unsubscribe'
import { close, db, resetDb, testEnv } from '../helpers/db'

afterAll(() => close())
beforeEach(() => resetDb())

const email = { subject: 's', html: '<p>h</p>', text: 't' }

describe('marketing consent and unsubscribe', () => {
  it('no consent row means no marketing', async () => {
    expect(await canSendMarketing(db, 'new@example.com')).toBe(false)
  })

  it('unsubscribing stops an already queued marketing email, but transactional email still goes', async () => {
    await recordMarketingConsent(db, { email: 'a@example.com', granted: true, source: 'checkout' })
    const marketing = await queueEmail(db, { to: 'a@example.com', kind: 'marketing', template: 'abandoned_cart', email })
    const transactional = await queueEmail(db, { to: 'a@example.com', kind: 'transactional', template: 'order_shipped', email })
    const token = await createUnsubscribeToken(testEnv, 'a@example.com')
    expect(await applyUnsubscribeToken(db, testEnv, token, 'unsubscribe', 'one_click')).toBe(true)
    expect(await deliverEmail(db, testEnv, marketing!)).toBe('cancelled')
    expect(await deliverEmail(db, testEnv, transactional!)).toBe('sent')
  })

  it('resubscribe works from the same link, and every change is recorded with a timestamp', async () => {
    const token = await createUnsubscribeToken(testEnv, 'b@example.com')
    await applyUnsubscribeToken(db, testEnv, token, 'resubscribe', 'unsubscribe_link')
    expect(await canSendMarketing(db, 'b@example.com')).toBe(true)
    await applyUnsubscribeToken(db, testEnv, token, 'unsubscribe', 'unsubscribe_link')
    expect(await canSendMarketing(db, 'b@example.com')).toBe(false)
    const rows = await db.select().from(schema.consents).where(eq(schema.consents.email, 'b@example.com'))
    expect(rows.map(r => r.granted)).toEqual([true, false])
  })

  it('an invalid token changes nothing', async () => {
    expect(await applyUnsubscribeToken(db, testEnv, 'not-a-real-token-at-all-xxxx', 'unsubscribe', 'unsubscribe_link')).toBe(false)
    expect(await db.select().from(schema.consents)).toHaveLength(0)
  })

  it('dedupe keys stop duplicate emails, and a message is only ever claimed once', async () => {
    const id = await queueEmail(db, { to: 'c@example.com', kind: 'transactional', template: 'x', email, dedupeKey: 'k1' })
    expect(await queueEmail(db, { to: 'c@example.com', kind: 'transactional', template: 'x', email, dedupeKey: 'k1' })).toBeNull()
    const results = await Promise.all([deliverEmail(db, testEnv, id!), deliverEmail(db, testEnv, id!)])
    expect(results.sort()).toEqual(['sent', 'skipped'])
  })

  it('failed sends are retried with backoff, not lost', async () => {
    const env = { ...testEnv, DEV_MAILBOX: undefined, RESEND_API_KEY: undefined }
    const id = await queueEmail(db, { to: 'd@example.com', kind: 'transactional', template: 'x', email })
    expect(await deliverEmail(db, env, id!)).toBe('retry')
    const [row] = await db.select().from(schema.emailOutbox).where(eq(schema.emailOutbox.id, id!))
    expect(row).toMatchObject({ status: 'pending', attempts: 1 })
    expect(row!.sendAfter.getTime()).toBeGreaterThan(Date.now())
  })
})
