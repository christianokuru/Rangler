import { and, eq, sql } from 'drizzle-orm'
import { discountCodes, discountRedemptions } from '../db/schema'
import type { DbOrTx } from '../utils/db'
import { AppError } from '../utils/errors'
import type { DiscountRule } from '../../shared/utils/pricing'
import { formatNaira } from '../../shared/utils/money'

export type DiscountRow = typeof discountCodes.$inferSelect

export type DiscountCheck
  = | { ok: true, discount: DiscountRow, rule: DiscountRule }
    | { ok: false, reason: string }

/** Validates a code against a subtotal. Pure checks; redemption happens atomically in `redeemDiscount`. */
export function checkDiscount(discount: DiscountRow | undefined, subtotalKobo: number, now = new Date()): DiscountCheck {
  if (!discount || !discount.active) return { ok: false, reason: 'This code isn’t valid' }
  if (discount.startsAt && discount.startsAt > now) return { ok: false, reason: 'This code isn’t active yet' }
  if (discount.endsAt && discount.endsAt <= now) return { ok: false, reason: 'This code has expired' }
  if (discount.maxRedemptions !== null && discount.redemptionCount >= discount.maxRedemptions) return { ok: false, reason: 'This code has been fully used' }
  if (subtotalKobo < discount.minSubtotalKobo) return { ok: false, reason: `This code needs a subtotal of at least ${formatNaira(discount.minSubtotalKobo)}` }
  return { ok: true, discount, rule: { type: discount.type, value: discount.value, minSubtotalKobo: discount.minSubtotalKobo } }
}

export async function findDiscount(db: DbOrTx, code: string) {
  const [discount] = await db.select().from(discountCodes).where(eq(discountCodes.code, code.toUpperCase())).limit(1)
  return discount
}

/** Inside the order transaction: one conditional increment, so parallel orders can't exceed the limit. */
export async function redeemDiscount(tx: DbOrTx, discountId: string, orderId: string) {
  const [updated] = await tx.update(discountCodes)
    .set({ redemptionCount: sql`${discountCodes.redemptionCount} + 1`, updatedAt: new Date() })
    .where(and(
      eq(discountCodes.id, discountId),
      eq(discountCodes.active, true),
      sql`(${discountCodes.maxRedemptions} IS NULL OR ${discountCodes.redemptionCount} < ${discountCodes.maxRedemptions})`,
      sql`(${discountCodes.startsAt} IS NULL OR ${discountCodes.startsAt} <= now())`,
      sql`(${discountCodes.endsAt} IS NULL OR ${discountCodes.endsAt} > now())`,
    ))
    .returning({ id: discountCodes.id })
  if (!updated) throw new AppError('DISCOUNT_INVALID', 'This code has just run out. Remove it to continue.')
  await tx.insert(discountRedemptions).values({ discountCodeId: discountId, orderId })
}

/** Gives the use back when an unpaid order expires or is cancelled before payment. */
export async function releaseRedemption(tx: DbOrTx, orderId: string) {
  const [redemption] = await tx.delete(discountRedemptions).where(eq(discountRedemptions.orderId, orderId)).returning()
  if (redemption) {
    await tx.update(discountCodes).set({ redemptionCount: sql`greatest(${discountCodes.redemptionCount} - 1, 0)` }).where(eq(discountCodes.id, redemption.discountCodeId))
  }
}

export async function createDiscountCode(db: DbOrTx, input: { code: string, type: 'percent' | 'fixed', value: number, minSubtotalKobo: number, maxRedemptions: number | null, startsAt: string | null, endsAt: string | null, active: boolean }) {
  const existing = await findDiscount(db, input.code)
  if (existing) throw new AppError('CONFLICT', 'That code already exists', { fields: { code: 'Already exists' } })
  const [created] = await db.insert(discountCodes).values({
    ...input,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
  }).returning()
  return created
}

export async function setDiscountActive(db: DbOrTx, id: string, active: boolean) {
  const [updated] = await db.update(discountCodes).set({ active, updatedAt: new Date() }).where(eq(discountCodes.id, id)).returning()
  if (!updated) throw new AppError('NOT_FOUND', 'Discount not found')
  return updated
}
