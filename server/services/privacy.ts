import { and, eq, inArray, lt, sql, type SQL } from 'drizzle-orm'
import { account, addresses, analyticsEvents, auditLog, carts, consents, dataRequests, emailOutbox, orders, rateLimit, reviews, session, user, verification } from '../db/schema'
import type { Db, DbOrTx } from '../utils/db'
import { sha256Hex } from '../utils/crypto'

/** Everything we hold about a signed-in customer, as JSON (NDPA right of access / portability). */
export async function exportUserData(db: DbOrTx, userId: string) {
  const [profile] = await db.select({ id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified, createdAt: user.createdAt }).from(user).where(eq(user.id, userId)).limit(1)
  if (!profile) return null
  const [addressRows, orderRows, consentRows, reviewRows, sessionRows, accountRows] = await Promise.all([
    db.select().from(addresses).where(eq(addresses.userId, userId)),
    db.select({ number: orders.number, status: orders.status, email: orders.email, shippingAddress: orders.shippingAddress, totalKobo: orders.totalKobo, createdAt: orders.createdAt }).from(orders).where(eq(orders.userId, userId)),
    db.select({ purpose: consents.purpose, granted: consents.granted, source: consents.source, createdAt: consents.createdAt }).from(consents).where(eq(consents.email, profile.email)),
    db.select({ rating: reviews.rating, title: reviews.title, body: reviews.body, createdAt: reviews.createdAt }).from(reviews).where(eq(reviews.userId, userId)),
    db.select({ createdAt: session.createdAt, expiresAt: session.expiresAt, userAgent: session.userAgent }).from(session).where(eq(session.userId, userId)),
    db.select({ providerId: account.providerId, createdAt: account.createdAt }).from(account).where(eq(account.userId, userId)),
  ])
  await db.insert(dataRequests).values({ userId, email: await sha256Hex(profile.email), type: 'export', status: 'completed', completedAt: new Date() })
  return {
    exportedAt: new Date().toISOString(),
    profile,
    signInMethods: accountRows,
    sessions: sessionRows,
    addresses: addressRows.map(({ userId: _u, ...a }) => a),
    orders: orderRows,
    marketingConsentHistory: consentRows,
    reviews: reviewRows,
  }
}

/**
 * Account deletion. Orders must be kept 6 years for tax, so they're anonymised: the email becomes a
 * one-way hash, and the address is reduced to the delivery zone. Everything else is deleted.
 */
export async function deleteUserAccount(db: Db, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [profile] = await tx.select({ email: user.email }).from(user).where(eq(user.id, userId)).for('update').limit(1)
    if (!profile) return
    const emailHash = await sha256Hex(profile.email)
    await anonymiseOrders(tx, eq(orders.userId, userId))
    await anonymiseOrders(tx, eq(orders.email, profile.email))
    await tx.update(reviews).set({ userId: null, authorName: 'Former customer' }).where(eq(reviews.userId, userId))
    // Keep proof of consent decisions, but without the address itself.
    await tx.update(consents).set({ email: `sha256:${emailHash}`, userId: null }).where(eq(consents.email, profile.email))
    await tx.update(emailOutbox).set({ status: 'cancelled' }).where(and(eq(emailOutbox.toEmail, profile.email), eq(emailOutbox.status, 'pending')))
    await tx.delete(emailOutbox).where(eq(emailOutbox.toEmail, profile.email))
    await tx.delete(verification).where(eq(verification.identifier, profile.email))
    await tx.delete(carts).where(eq(carts.userId, userId))
    await tx.delete(user).where(eq(user.id, userId)) // cascades sessions, accounts, addresses, 2FA
    await tx.insert(dataRequests).values({ userId: null, email: emailHash, type: 'deletion', status: 'completed', completedAt: new Date() })
  })
}

async function anonymiseOrders(tx: DbOrTx, where: SQL) {
  const rows = await tx.select({ id: orders.id, email: orders.email, zone: orders.zone }).from(orders).where(where)
  for (const row of rows) {
    await tx.update(orders).set({
      email: `anon-${(await sha256Hex(row.email)).slice(0, 16)}@deleted.invalid`,
      userId: null,
      shippingAddress: { fullName: 'Deleted', phone: '', line1: '', area: '', zone: row.zone },
      anonymisedAt: new Date(),
    }).where(eq(orders.id, row.id))
  }
}

/** Daily retention job (periods in docs/privacy.md). Returns counts per table for the log. */
export async function runRetention(db: Db, now = new Date()) {
  const days = (n: number) => new Date(now.getTime() - n * 86_400_000)
  const result: Record<string, number> = {}
  const count = (rows: unknown[]) => rows.length

  result.guestCarts = count(await db.delete(carts).where(and(sql`${carts.userId} IS NULL`, lt(carts.updatedAt, days(30)))).returning({ id: carts.id }))
  result.userCarts = count(await db.delete(carts).where(and(sql`${carts.userId} IS NOT NULL`, lt(carts.updatedAt, days(180)))).returning({ id: carts.id }))
  result.emails = count(await db.delete(emailOutbox).where(and(inArray(emailOutbox.status, ['sent', 'failed', 'cancelled']), lt(emailOutbox.createdAt, days(90)))).returning({ id: emailOutbox.id }))
  result.analytics = count(await db.delete(analyticsEvents).where(lt(analyticsEvents.createdAt, days(396))).returning({ id: analyticsEvents.id }))
  result.audit = count(await db.delete(auditLog).where(lt(auditLog.createdAt, days(730))).returning({ id: auditLog.id }))
  result.verifications = count(await db.delete(verification).where(lt(verification.expiresAt, now)).returning({ id: verification.id }))
  result.sessions = count(await db.delete(session).where(lt(session.expiresAt, now)).returning({ id: session.id }))
  result.rateLimits = count(await db.delete(rateLimit).where(lt(rateLimit.lastRequest, now.getTime() - 86_400_000)).returning({ id: rateLimit.id }))
  // Orders: 6 years for tax, then anonymised (not deleted, to keep totals consistent).
  const old = await db.select({ id: orders.id }).from(orders).where(and(lt(orders.createdAt, days(6 * 365 + 2)), sql`${orders.anonymisedAt} IS NULL`)).limit(500)
  for (const { id } of old) await anonymiseOrders(db, eq(orders.id, id))
  result.ordersAnonymised = old.length
  return result
}
