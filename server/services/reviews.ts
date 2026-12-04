import { and, desc, eq } from 'drizzle-orm'
import { orderItems, orders, reviews } from '../db/schema'
import type { DbOrTx } from '../utils/db'
import { AppError } from '../utils/errors'

/** Only someone whose order containing the product was delivered can review it, once per order. */
const firstName = (name?: string | null) => name?.trim().split(/\s+/)[0] ?? ''

export async function submitReview(db: DbOrTx, userId: string, authorName: string, input: { orderId: string, productId: string, rating: number, title: string, body: string }) {
  const [eligible] = await db.select({ id: orders.id, shippingAddress: orders.shippingAddress }).from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(and(eq(orders.id, input.orderId), eq(orders.userId, userId), eq(orders.status, 'delivered'), eq(orderItems.productId, input.productId)))
    .limit(1)
  if (!eligible) throw new AppError('FORBIDDEN', 'You can review a ring once it has been delivered')
  const [created] = await db.insert(reviews).values({ ...input, userId, authorName: firstName(authorName) || firstName(eligible.shippingAddress.fullName) || 'Customer' })
    .onConflictDoNothing({ target: [reviews.orderId, reviews.productId] }).returning({ id: reviews.id })
  if (!created) throw new AppError('CONFLICT', 'You’ve already reviewed this ring')
  return created
}

export async function listReviewsForModeration(db: DbOrTx, status: 'pending' | 'approved' | 'rejected' = 'pending') {
  return db.select().from(reviews).where(eq(reviews.status, status)).orderBy(desc(reviews.createdAt)).limit(100)
}

export async function moderateReview(db: DbOrTx, id: string, status: 'approved' | 'rejected') {
  const [updated] = await db.update(reviews).set({ status }).where(eq(reviews.id, id)).returning({ id: reviews.id, productId: reviews.productId })
  if (!updated) throw new AppError('NOT_FOUND', 'Review not found')
  return updated
}
