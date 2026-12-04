import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import * as schema from '../../server/db/schema'
import { addItem, createCart, getCartView, mergeGuestCart, updateItem } from '../../server/services/cart'
import { cancelOrder, confirmPayment, createOrder, getOrderForViewer, orderAccessToken, refundOrder, releaseExpiredReservations } from '../../server/services/orders'
import type { AppError } from '../../server/utils/errors'
import { checkoutInput, close, db, fakeProvider, resetDb, seedProduct, testEnv } from '../helpers/db'

afterAll(() => close())
beforeEach(() => resetDb())

async function cartWith(variantId: string, quantity = 1) {
  const cartId = await createCart(db, null)
  await addItem(db, cartId, variantId, quantity)
  return cartId
}

async function totalFor(cartId: string, zone = 'mainland') {
  return (await getCartView(db, cartId, zone)).totals.totalKobo
}

async function variant(id: string) {
  const [v] = await db.select().from(schema.productVariants).where(eq(schema.productVariants.id, id))
  return v!
}

async function place(cartId: string, overrides: Record<string, unknown> = {}, provider = fakeProvider().provider) {
  return createOrder({ db, env: testEnv, provider, cartId, userId: null }, checkoutInput({ expectedTotalKobo: await totalFor(cartId), ...overrides }) as never)
}

describe('checkout', () => {
  it('two buyers, one last ring: exactly one order succeeds', async () => {
    const { variants } = await seedProduct({ stock: [1] })
    const v = variants[0]!
    const [a, b] = [await cartWith(v.id), await cartWith(v.id)]
    const results = await Promise.allSettled([place(a), place(b)])
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    const failure = results.find(r => r.status === 'rejected') as PromiseRejectedResult
    expect((failure.reason as AppError).code).toBe('OUT_OF_STOCK')
    expect(await variant(v.id)).toMatchObject({ stockAvailable: 0, stockReserved: 1 })
    expect(await db.select().from(schema.orders)).toHaveLength(1)
  })

  it('recalculates prices on the server and stops if the total the customer saw is different', async () => {
    const { variants } = await seedProduct({ priceNaira: 400_000 })
    const cartId = await cartWith(variants[0]!.id)
    await expect(place(cartId, { expectedTotalKobo: 1 })).rejects.toMatchObject({ code: 'PRICE_CHANGED' })
    expect(await db.select().from(schema.orders)).toHaveLength(0)
  })

  it('stops when a price changed after it was added, without reserving anything', async () => {
    const { variants } = await seedProduct({ priceNaira: 400_000 })
    const cartId = await cartWith(variants[0]!.id)
    const seenTotal = await totalFor(cartId)
    await db.update(schema.productVariants).set({ priceKobo: 450_000_00 }).where(eq(schema.productVariants.id, variants[0]!.id))
    await expect(place(cartId, { expectedTotalKobo: seenTotal })).rejects.toMatchObject({ code: 'PRICE_CHANGED' })
    expect(await variant(variants[0]!.id)).toMatchObject({ stockReserved: 0 })
  })

  it('is idempotent: the same key twice returns the same order (double-click on Pay)', async () => {
    const { variants } = await seedProduct({ stock: [5] })
    const cartId = await cartWith(variants[0]!.id)
    const key = crypto.randomUUID()
    const [first, second] = await Promise.all([place(cartId, { idempotencyKey: key }), place(cartId, { idempotencyKey: key })].map(p => p.catch(e => e)))
    const ok = [first, second].filter(r => !(r instanceof Error))
    expect(ok.length).toBeGreaterThanOrEqual(1)
    expect(await db.select().from(schema.orders)).toHaveLength(1)
    const again = await place(cartId, { idempotencyKey: key })
    expect(again.orderId).toBe((ok[0] as { orderId: string }).orderId)
    expect(await variant(variants[0]!.id)).toMatchObject({ stockAvailable: 4, stockReserved: 1 })
  })

  it('refuses to check out lines that are out of stock or unpublished', async () => {
    const { variants, product } = await seedProduct({ stock: [2] })
    const cartId = await cartWith(variants[0]!.id, 2)
    await db.update(schema.productVariants).set({ stockAvailable: 1 }).where(eq(schema.productVariants.id, variants[0]!.id))
    await expect(place(cartId)).rejects.toMatchObject({ code: 'OUT_OF_STOCK' })
    await db.update(schema.products).set({ status: 'archived' }).where(eq(schema.products.id, product.id))
    expect((await getCartView(db, cartId)).lines[0]!.issue).toBe('unavailable')
  })

  it('a single-use code can only be redeemed once, even in parallel', async () => {
    const { variants } = await seedProduct({ stock: [5, 5] })
    await db.insert(schema.discountCodes).values({ code: 'ONCE', type: 'percent', value: 10, maxRedemptions: 1 })
    const carts = [await cartWith(variants[0]!.id), await cartWith(variants[1]!.id)]
    for (const c of carts) await db.update(schema.carts).set({ discountCode: 'ONCE' }).where(eq(schema.carts.id, c))
    const results = await Promise.allSettled(carts.map(c => place(c)))
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
    expect(((results.find(r => r.status === 'rejected') as PromiseRejectedResult).reason as AppError).code).toBe('DISCOUNT_INVALID')
    const [code] = await db.select().from(schema.discountCodes)
    expect(code!.redemptionCount).toBe(1)
  })

  it('rejects an expired code and a code below its minimum', async () => {
    const { variants } = await seedProduct({ priceNaira: 100_000 })
    await db.insert(schema.discountCodes).values([{ code: 'OLD', type: 'percent', value: 10, endsAt: new Date(Date.now() - 1000) }, { code: 'BIG', type: 'fixed', value: 1000_00, minSubtotalKobo: 1_000_000_00 }])
    const cartId = await cartWith(variants[0]!.id)
    for (const code of ['OLD', 'BIG']) {
      await db.update(schema.carts).set({ discountCode: code }).where(eq(schema.carts.id, cartId))
      const view = await getCartView(db, cartId)
      expect(view.discount?.valid).toBe(false)
      expect(view.totals.discountKobo).toBe(0)
    }
  })
})

describe('payment confirmation (webhook path)', () => {
  async function pendingOrder(stock = [3]) {
    const { variants } = await seedProduct({ stock })
    const cartId = await cartWith(variants[0]!.id)
    const result = await place(cartId)
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, result.orderId))
    return { order: order!, variantId: variants[0]!.id, cartId }
  }

  it('marks paid only when the verified amount matches, consumes the reservation, clears the cart, queues one email', async () => {
    const { order, variantId, cartId } = await pendingOrder()
    const deps = { db, env: testEnv, provider: fakeProvider().provider }
    expect(await confirmPayment(deps, order.paymentReference, order.totalKobo - 1)).toBe('amount_mismatch')
    expect(await confirmPayment(deps, order.paymentReference, order.totalKobo)).toBe('paid')
    expect(await confirmPayment(deps, order.paymentReference, order.totalKobo)).toBe('already_paid')
    expect(await variant(variantId)).toMatchObject({ stockAvailable: 2, stockReserved: 0 })
    expect((await getCartView(db, cartId)).count).toBe(0)
    expect(await db.select().from(schema.emailOutbox)).toHaveLength(1)
  })

  it('expires unpaid orders after 30 minutes and gives the stock back', async () => {
    const { order, variantId } = await pendingOrder()
    await db.update(schema.orders).set({ reservationExpiresAt: new Date(Date.now() - 1000) }).where(eq(schema.orders.id, order.id))
    expect(await releaseExpiredReservations(db, testEnv)).toBe(1)
    expect(await variant(variantId)).toMatchObject({ stockAvailable: 3, stockReserved: 0 })
    const [after] = await db.select().from(schema.orders).where(eq(schema.orders.id, order.id))
    expect(after!.status).toBe('cancelled')
  })

  it('late payment: re-reserves if the ring is still there, otherwise refunds automatically', async () => {
    const fp = fakeProvider()
    const first = await pendingOrder([1])
    await db.update(schema.orders).set({ reservationExpiresAt: new Date(Date.now() - 1000) }).where(eq(schema.orders.id, first.order.id))
    await releaseExpiredReservations(db, testEnv)
    // Someone else buys the last one before the late payment arrives.
    await db.update(schema.productVariants).set({ stockAvailable: 0 }).where(eq(schema.productVariants.id, first.variantId))
    expect(await confirmPayment({ db, env: testEnv, provider: fp.provider }, first.order.paymentReference, first.order.totalKobo)).toBe('refunded_late')
    expect(fp.refunds).toEqual([{ reference: first.order.paymentReference, amountKobo: first.order.totalKobo }])

    const second = await pendingOrder([2])
    await db.update(schema.orders).set({ reservationExpiresAt: new Date(Date.now() - 1000) }).where(eq(schema.orders.id, second.order.id))
    await releaseExpiredReservations(db, testEnv)
    expect(await confirmPayment({ db, env: testEnv, provider: fp.provider }, second.order.paymentReference, second.order.totalKobo)).toBe('paid')
    expect(await variant(second.variantId)).toMatchObject({ stockAvailable: 1, stockReserved: 0 })
  })
})

describe('refunds and cancellations', () => {
  async function paidOrder(qty = 2) {
    const { variants } = await seedProduct({ stock: [5] })
    const cartId = await cartWith(variants[0]!.id, qty)
    const fp = fakeProvider()
    const { orderId } = await place(cartId, {}, fp.provider)
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId))
    await confirmPayment({ db, env: testEnv, provider: fp.provider }, order!.paymentReference, order!.totalKobo)
    return { orderId, variantId: variants[0]!.id, total: order!.totalKobo, fp }
  }

  it('partial refund with one item restocked, then never more than was sold', async () => {
    const { orderId, variantId, total, fp } = await paidOrder(2)
    const [item] = await db.select().from(schema.orderItems).where(eq(schema.orderItems.orderId, orderId))
    const deps = { db, env: testEnv, provider: fp.provider }
    const r1 = await refundOrder(deps, orderId, { amountKobo: 1000_00, reason: 'Returned one', restockItems: [{ orderItemId: item!.id, quantity: 1 }] }, 'admin:test')
    expect(r1.status).toBe('paid')
    expect(await variant(variantId)).toMatchObject({ stockAvailable: 4 })
    await expect(refundOrder(deps, orderId, { amountKobo: 100_00, reason: 'x', restockItems: [{ orderItemId: item!.id, quantity: 2 }] }, 'admin:test')).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(refundOrder(deps, orderId, { amountKobo: total, reason: 'too much', restockItems: [] }, 'admin:test')).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('cancelling a paid order refunds the rest and restocks everything', async () => {
    const { orderId, variantId, total, fp } = await paidOrder(2)
    await cancelOrder({ db, env: testEnv, provider: fp.provider }, orderId, 'Customer changed their mind', 'admin:test')
    const [order] = await db.select().from(schema.orders).where(eq(schema.orders.id, orderId))
    expect(order).toMatchObject({ status: 'cancelled', refundedKobo: total })
    expect(await variant(variantId)).toMatchObject({ stockAvailable: 5, stockReserved: 0 })
  })
})

describe('access control', () => {
  it('an order is visible only to its owner or with its secret token', async () => {
    const { variants } = await seedProduct()
    const { orderId } = await place(await cartWith(variants[0]!.id))
    await expect(getOrderForViewer(db, testEnv, orderId, { userId: null })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(getOrderForViewer(db, testEnv, orderId, { userId: null, token: 'x'.repeat(40) })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(getOrderForViewer(db, testEnv, orderId, { userId: 'someone-else' })).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await getOrderForViewer(db, testEnv, orderId, { userId: null, token: await orderAccessToken(testEnv, orderId) })).id).toBe(orderId)
  })

  it('one cart cannot change another cart’s lines (BOLA)', async () => {
    const { variants } = await seedProduct({ stock: [5] })
    const victim = await cartWith(variants[0]!.id)
    const [line] = await db.select().from(schema.cartItems).where(eq(schema.cartItems.cartId, victim))
    const attacker = await createCart(db, null)
    await expect(updateItem(db, attacker, line!.id, 0)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await getCartView(db, victim)).count).toBe(1)
  })

  it('merging a guest cart into a user cart keeps within stock and per-line limits', async () => {
    const { variants } = await seedProduct({ stock: [4] })
    await db.insert(schema.user).values({ id: 'u1', name: 'U', email: 'u1@example.com' })
    const userCart = await createCart(db, 'u1')
    await addItem(db, userCart, variants[0]!.id, 3)
    const guest = await cartWith(variants[0]!.id, 3)
    const merged = await mergeGuestCart(db, guest, 'u1')
    expect(merged).toBe(userCart)
    expect((await getCartView(db, userCart)).lines[0]!.quantity).toBe(4)
  })
})
