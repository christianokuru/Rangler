import { and, asc, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm'
import { addresses, orderEvents, orderItems, orders, productVariants, refunds, stockReservations } from '../db/schema'
import type { AddressSnapshot } from '../db/schema'
import type { Db, DbOrTx } from '../utils/db'
import type { AppEnv } from '../utils/env'
import { AppError } from '../utils/errors'
import { hmacHex, randomToken, safeEqual } from '../utils/crypto'
import type { CheckoutInput } from '../../shared/schemas/store'
import { ORDER_TRANSITIONS, RESERVATION_MINUTES, type OrderStatus } from '../../shared/utils/constants'
import { findZone } from '../../shared/utils/shipping'
import { getCartView, clearPurchasedLines } from './cart'
import { checkDiscount, findDiscount, redeemDiscount, releaseRedemption } from './discounts'
import { recordMarketingConsent } from './consent'
import { queueEmail } from './email'
import { orderConfirmationEmail, orderStatusEmail, refundEmail, abandonedCartEmail, type OrderEmailData } from './email-templates'
import type { PaymentProvider } from './payments'
import { unsubscribeUrl } from './unsubscribe'

export type OrderRow = typeof orders.$inferSelect

const ORDER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function newOrderNumber(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return `RG-${[...bytes].map(b => ORDER_ALPHABET[b % ORDER_ALPHABET.length]).join('')}`
}

/**
 * The secret that lets a guest view their order (confirmation page, email links). Derived with HMAC from
 * the order id, so it needs no storage and can't be guessed without ORDER_TOKEN_SECRET.
 */
export async function orderAccessToken(env: AppEnv, orderId: string): Promise<string> {
  return (await hmacHex(env.ORDER_TOKEN_SECRET, `order-view:${orderId}`)).slice(0, 40)
}

export async function orderViewUrl(env: AppEnv, orderId: string): Promise<string> {
  return `${env.NUXT_PUBLIC_SITE_URL}/order/${orderId}?t=${await orderAccessToken(env, orderId)}`
}

async function logEvent(db: DbOrTx, orderId: string, from: OrderStatus | null, to: OrderStatus, actor: string, note?: string) {
  await db.insert(orderEvents).values({ orderId, fromStatus: from, toStatus: to, actor, note: note ?? null })
}

// ---- Checkout ----------------------------------------------------------------------------

export interface CheckoutResult {
  orderId: string
  number: string
  accessToken: string
  authorizationUrl: string
}

interface CheckoutContext {
  db: Db
  env: AppEnv
  provider: PaymentProvider
  cartId: string
  userId: string | null
}

/**
 * Creates an order from the cart: recalculates every price on the server, reserves stock atomically,
 * redeems the discount, and opens a payment. Safe to retry with the same idempotency key.
 */
export async function createOrder(ctx: CheckoutContext, input: CheckoutInput): Promise<CheckoutResult> {
  const { db, env } = ctx

  const [existing] = await db.select().from(orders).where(eq(orders.idempotencyKey, input.idempotencyKey)).limit(1)
  if (existing) return resumeExisting(ctx, existing, input.email)

  const zone = findZone(input.address.zone)
  if (!zone) throw new AppError('VALIDATION', 'Choose a delivery area', { fields: { 'address.zone': 'Choose a delivery area' } })

  const view = await getCartView(db, ctx.cartId, zone.code)
  if (!view.lines.length) throw new AppError('CART_EMPTY', 'Your bag is empty')
  if (view.blocked) throw new AppError('OUT_OF_STOCK', 'Some rings in your bag are no longer available in that quantity. Please review your bag.', { lines: view.lines.filter(l => l.issue && l.issue !== 'price_changed').map(l => l.id) })
  if (view.discount && !view.discount.valid) throw new AppError('DISCOUNT_INVALID', view.discount.message ?? 'This code can’t be used', { code: view.discount.code })
  if (view.totals.totalKobo !== input.expectedTotalKobo) {
    throw new AppError('PRICE_CHANGED', 'Your total has changed. Please check the new total before paying.', { totals: view.totals })
  }

  const discount = view.discount?.valid ? await findDiscount(db, view.discount.code) : undefined
  const number = newOrderNumber()
  const reference = `${number}-${randomToken(6)}`
  const expiresAt = new Date(Date.now() + RESERVATION_MINUTES * 60_000)
  const address: AddressSnapshot = input.address

  const order = await db.transaction(async (tx) => {
    const [created] = await tx.insert(orders).values({
      number,
      userId: ctx.userId,
      email: input.email,
      status: 'pending_payment',
      shippingAddress: address,
      zone: zone.code,
      subtotalKobo: view.totals.subtotalKobo,
      discountKobo: view.totals.discountKobo,
      shippingKobo: view.totals.shippingKobo,
      totalKobo: view.totals.totalKobo,
      vatKobo: view.totals.vatKobo,
      discountCode: discount?.code ?? null,
      plainPackaging: input.plainPackaging,
      paymentReference: reference,
      idempotencyKey: input.idempotencyKey,
      cartId: ctx.cartId,
      reservationExpiresAt: expiresAt,
    }).returning()
    if (!created) throw new Error('Order insert returned nothing')

    for (const line of view.lines) {
      // Conditional decrement: succeeds only if enough stock remains AND the price is still the one we charged.
      const [reserved] = await tx.update(productVariants).set({
        stockAvailable: sql`${productVariants.stockAvailable} - ${line.quantity}`,
        stockReserved: sql`${productVariants.stockReserved} + ${line.quantity}`,
      }).where(and(
        eq(productVariants.id, line.variantId),
        eq(productVariants.isActive, true),
        sql`${productVariants.stockAvailable} >= ${line.quantity}`,
        eq(productVariants.priceKobo, line.unitPriceKobo),
      )).returning({ id: productVariants.id })
      if (!reserved) {
        throw new AppError('OUT_OF_STOCK', `Sorry, ${line.productName} (${line.variantLabel}) just sold out or changed. Please review your bag.`, { lines: [line.id] })
      }
      await tx.insert(stockReservations).values({ orderId: created.id, variantId: line.variantId, quantity: line.quantity, expiresAt })
    }

    await tx.insert(orderItems).values(view.lines.map(line => ({
      orderId: created.id,
      variantId: line.variantId,
      productId: line.productId,
      productName: line.productName,
      variantLabel: line.variantLabel,
      sku: line.sku,
      imageSrc: line.imageSrc,
      unitPriceKobo: line.unitPriceKobo,
      quantity: line.quantity,
      lineTotalKobo: line.unitPriceKobo * line.quantity,
    })))

    if (discount) {
      const check = checkDiscount(discount, view.totals.subtotalKobo)
      if (!check.ok) throw new AppError('DISCOUNT_INVALID', check.reason)
      await redeemDiscount(tx, discount.id, created.id)
    }
    await logEvent(tx, created.id, null, 'pending_payment', ctx.userId ? `customer:${ctx.userId}` : 'guest')
    if (input.marketingOptIn) await recordMarketingConsent(tx, { email: input.email, userId: ctx.userId, granted: true, source: 'checkout' })
    if (input.saveAddress && ctx.userId) await saveAddress(tx, ctx.userId, address)
    return created
  })

  const authorizationUrl = await openPayment(ctx, order)
  return { orderId: order.id, number: order.number, accessToken: await orderAccessToken(env, order.id), authorizationUrl }
}

async function saveAddress(db: DbOrTx, userId: string, address: AddressSnapshot) {
  const [{ total } = { total: 0 }] = await db.select({ total: sql<number>`count(*)::int` }).from(addresses).where(eq(addresses.userId, userId))
  if (total >= 10) return
  await db.insert(addresses).values({ userId, ...address, line2: address.line2 ?? null, landmark: address.landmark ?? null, isDefault: total === 0 })
}

async function openPayment(ctx: Omit<CheckoutContext, 'cartId'>, order: OrderRow): Promise<string> {
  const callbackUrl = await orderViewUrl(ctx.env, order.id)
  const { authorizationUrl } = await ctx.provider.initialize({ email: order.email, amountKobo: order.totalKobo, reference: order.paymentReference, callbackUrl, orderId: order.id })
  await ctx.db.update(orders).set({ paymentAuthorizationUrl: authorizationUrl, updatedAt: new Date() }).where(eq(orders.id, order.id))
  return authorizationUrl
}

/** Same idempotency key again (double click, retry after a network error): return the same order, never a second one. */
async function resumeExisting(ctx: CheckoutContext, order: OrderRow, email: string): Promise<CheckoutResult> {
  if (order.email !== email.toLowerCase() || order.cartId !== ctx.cartId) throw new AppError('CONFLICT', 'This checkout was already used. Please refresh the page.')
  if (order.status !== 'pending_payment') throw new AppError('CONFLICT', 'This order is already being processed', { orderId: order.id })
  const authorizationUrl = order.paymentAuthorizationUrl ?? await openPayment(ctx, order)
  return { orderId: order.id, number: order.number, accessToken: await orderAccessToken(ctx.env, order.id), authorizationUrl }
}

/** "Try payment again" for an order still awaiting payment: a new reference (Paystack references are single-use). */
export async function retryPayment(ctx: Omit<CheckoutContext, 'cartId'>, order: OrderRow): Promise<string> {
  if (order.status !== 'pending_payment') throw new AppError('CONFLICT', 'This order can no longer be paid. Please start again from your bag.')
  if (order.reservationExpiresAt && order.reservationExpiresAt < new Date()) throw new AppError('CONFLICT', 'This checkout expired. Your bag is saved, so please check out again.')
  const reference = `${order.number}-${randomToken(6)}`
  const [updated] = await ctx.db.update(orders).set({ paymentReference: reference, paymentAuthorizationUrl: null, updatedAt: new Date() })
    .where(and(eq(orders.id, order.id), eq(orders.status, 'pending_payment'))).returning()
  if (!updated) throw new AppError('CONFLICT', 'This order can no longer be paid')
  return openPayment(ctx, updated)
}

// ---- Access ------------------------------------------------------------------------------

/** Owner (signed in) or holder of the order's secret token. Anything else looks like "not found". */
export async function getOrderForViewer(db: DbOrTx, env: AppEnv, orderId: string, viewer: { userId: string | null, token?: string }): Promise<OrderRow> {
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  if (!order || order.anonymisedAt) throw new AppError('NOT_FOUND', 'Order not found')
  const ownsIt = viewer.userId !== null && order.userId === viewer.userId
  const hasToken = viewer.token ? safeEqual(viewer.token, await orderAccessToken(env, order.id)) : false
  if (!ownsIt && !hasToken) throw new AppError('NOT_FOUND', 'Order not found')
  return order
}

export async function orderDetail(db: DbOrTx, order: OrderRow) {
  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.productName)),
    db.select({ toStatus: orderEvents.toStatus, createdAt: orderEvents.createdAt, note: orderEvents.note }).from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.createdAt)),
  ])
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    email: order.email,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    shippingAddress: order.shippingAddress,
    zone: order.zone,
    plainPackaging: order.plainPackaging,
    subtotalKobo: order.subtotalKobo,
    discountKobo: order.discountKobo,
    discountCode: order.discountCode,
    shippingKobo: order.shippingKobo,
    totalKobo: order.totalKobo,
    vatKobo: order.vatKobo,
    refundedKobo: order.refundedKobo,
    reservationExpiresAt: order.reservationExpiresAt,
    items: items.map(i => ({ id: i.id, productId: i.productId, productName: i.productName, variantLabel: i.variantLabel, imageSrc: i.imageSrc, unitPriceKobo: i.unitPriceKobo, quantity: i.quantity, lineTotalKobo: i.lineTotalKobo })),
    events: events.filter(e => e.toStatus !== 'pending_payment' || events.length === 1).map(e => ({ status: e.toStatus, at: e.createdAt })),
  }
}

export async function listOrdersForUser(db: DbOrTx, userId: string, limit = 20, cursor?: string) {
  const rows = await db.select({ id: orders.id, number: orders.number, status: orders.status, totalKobo: orders.totalKobo, createdAt: orders.createdAt })
    .from(orders)
    .where(and(eq(orders.userId, userId), isNull(orders.anonymisedAt), cursor ? lt(orders.createdAt, new Date(cursor)) : undefined))
    .orderBy(desc(orders.createdAt)).limit(limit + 1)
  const page = rows.slice(0, limit)
  return { items: page, nextCursor: rows.length > limit ? page[page.length - 1]?.createdAt.toISOString() ?? null : null }
}

// ---- Emails ------------------------------------------------------------------------------

async function orderEmailData(db: DbOrTx, env: AppEnv, order: OrderRow): Promise<OrderEmailData> {
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id))
  const a = order.shippingAddress
  const zone = findZone(order.zone)
  return {
    number: order.number,
    customerName: a.fullName.split(' ')[0] ?? a.fullName,
    viewUrl: await orderViewUrl(env, order.id),
    items: items.map(i => ({ name: i.productName, variant: i.variantLabel, quantity: i.quantity, lineTotalKobo: i.lineTotalKobo })),
    subtotalKobo: order.subtotalKobo,
    discountKobo: order.discountKobo,
    shippingKobo: order.shippingKobo,
    totalKobo: order.totalKobo,
    vatKobo: order.vatKobo,
    addressLines: [a.fullName, a.line1, a.line2, `${a.area}, Lagos`, zone ? `${zone.name} zone` : '', a.phone].filter((l): l is string => Boolean(l)),
    plainPackaging: order.plainPackaging,
  }
}

// ---- Payment confirmation (webhook only) -------------------------------------------------

export type PaymentOutcome = 'paid' | 'already_paid' | 'refunded_late' | 'amount_mismatch' | 'order_not_found' | 'ignored'

/**
 * Called only from the verified webhook after the provider's Verify API confirmed the charge.
 * Handles the late case: if the reservation already expired, re-reserve if stock allows, else refund.
 */
export async function confirmPayment(deps: { db: Db, env: AppEnv, provider: PaymentProvider }, reference: string, verifiedAmountKobo: number): Promise<PaymentOutcome> {
  const { db, env } = deps
  const outcome = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.paymentReference, reference)).for('update').limit(1)
    if (!order) return { result: 'order_not_found' as const }
    if (order.status === 'paid' || order.paidAt) return { result: 'already_paid' as const }
    if (verifiedAmountKobo !== order.totalKobo) return { result: 'amount_mismatch' as const }
    if (order.status !== 'pending_payment' && order.status !== 'cancelled') return { result: 'ignored' as const }

    const items = await tx.select({ variantId: orderItems.variantId, quantity: orderItems.quantity }).from(orderItems).where(eq(orderItems.orderId, order.id))
    const open = await tx.select().from(stockReservations).where(and(eq(stockReservations.orderId, order.id), isNull(stockReservations.releasedAt), isNull(stockReservations.consumedAt)))

    if (order.status === 'pending_payment' && open.length) {
      for (const r of open) {
        await tx.update(productVariants).set({ stockReserved: sql`${productVariants.stockReserved} - ${r.quantity}` }).where(eq(productVariants.id, r.variantId))
      }
      await tx.update(stockReservations).set({ consumedAt: new Date() }).where(inArray(stockReservations.id, open.map(r => r.id)))
    }
    else {
      // Late payment: the reservation was released. Take the stock again only if it's still there.
      for (const item of items) {
        if (!item.variantId) throw new LateStockError()
        const [taken] = await tx.update(productVariants).set({ stockAvailable: sql`${productVariants.stockAvailable} - ${item.quantity}` })
          .where(and(eq(productVariants.id, item.variantId), sql`${productVariants.stockAvailable} >= ${item.quantity}`)).returning({ id: productVariants.id })
        if (!taken) throw new LateStockError()
      }
    }
    await tx.update(orders).set({ status: 'paid', paidAt: new Date(), reservationExpiresAt: null, updatedAt: new Date(), version: sql`${orders.version} + 1` }).where(eq(orders.id, order.id))
    await logEvent(tx, order.id, order.status, 'paid', 'webhook')
    if (order.cartId) await clearPurchasedLines(tx, order.cartId, items.map(i => i.variantId).filter((v): v is string => Boolean(v)))
    const updated = { ...order, status: 'paid' as const }
    await queueEmail(tx, { to: order.email, kind: 'transactional', template: 'order_confirmation', email: orderConfirmationEmail(await orderEmailData(tx, env, updated), env.NUXT_PUBLIC_SITE_URL), dedupeKey: `order-confirmation:${order.id}` })
    return { result: 'paid' as const }
  }).catch(async (error) => {
    if (error instanceof LateStockError) return { result: 'late_no_stock' as const }
    throw error
  })

  if (outcome.result === 'late_no_stock') {
    await refundLatePayment(deps, reference)
    return 'refunded_late'
  }
  return outcome.result
}

class LateStockError extends Error {}

async function refundLatePayment(deps: { db: Db, env: AppEnv, provider: PaymentProvider }, reference: string) {
  const { db, env, provider } = deps
  const [order] = await db.select().from(orders).where(eq(orders.paymentReference, reference)).limit(1)
  if (!order || order.status === 'refunded') return
  const { providerReference } = await provider.refund({ reference, amountKobo: order.totalKobo })
  await db.transaction(async (tx) => {
    await tx.update(orders).set({ status: 'refunded', refundedKobo: order.totalKobo, updatedAt: new Date() }).where(eq(orders.id, order.id))
    await logEvent(tx, order.id, order.status, 'refunded', 'system', 'Paid after the reservation expired and the ring had sold out. Refunded automatically.')
    await tx.insert(refunds).values({ orderId: order.id, amountKobo: order.totalKobo, reason: 'Sold out before payment completed', restocked: false, providerReference, status: 'issued', actor: 'system' })
    await queueEmail(tx, {
      to: order.email,
      kind: 'transactional',
      template: 'order_refunded',
      email: refundEmail({ number: order.number, customerName: order.shippingAddress.fullName.split(' ')[0] ?? '', amountKobo: order.totalKobo, reason: 'Your payment arrived after the ring you chose had sold out, so we refunded you in full. We’re sorry.', viewUrl: await orderViewUrl(env, order.id) }, env.NUXT_PUBLIC_SITE_URL),
      dedupeKey: `order-late-refund:${order.id}`,
    })
  })
}

// ---- Reservation expiry (cron) -----------------------------------------------------------

/** Releases stock held by unpaid orders past their 30-minute window and cancels those orders. */
export async function releaseExpiredReservations(db: Db, env: AppEnv, limit = 50): Promise<number> {
  const due = await db.select({ id: orders.id }).from(orders)
    .where(and(eq(orders.status, 'pending_payment'), lt(orders.reservationExpiresAt, new Date())))
    .limit(limit)
  let released = 0
  for (const { id } of due) {
    const done = await db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(and(eq(orders.id, id), eq(orders.status, 'pending_payment'))).for('update', { skipLocked: true }).limit(1)
      if (!order) return false
      await releaseOrderStock(tx, order.id)
      await releaseRedemption(tx, order.id)
      await tx.update(orders).set({ status: 'cancelled', updatedAt: new Date() }).where(eq(orders.id, order.id))
      await logEvent(tx, order.id, 'pending_payment', 'cancelled', 'system', 'Payment not completed within 30 minutes')
      await queueAbandonedCart(tx, env, order)
      return true
    })
    if (done) released++
  }
  return released
}

async function releaseOrderStock(tx: DbOrTx, orderId: string) {
  const open = await tx.select().from(stockReservations).where(and(eq(stockReservations.orderId, orderId), isNull(stockReservations.releasedAt), isNull(stockReservations.consumedAt)))
  for (const r of open) {
    await tx.update(productVariants).set({
      stockAvailable: sql`${productVariants.stockAvailable} + ${r.quantity}`,
      stockReserved: sql`greatest(${productVariants.stockReserved} - ${r.quantity}, 0)`,
    }).where(eq(productVariants.id, r.variantId))
  }
  if (open.length) await tx.update(stockReservations).set({ releasedAt: new Date() }).where(inArray(stockReservations.id, open.map(r => r.id)))
}

/** Marketing email; consent is checked again when it's sent. */
async function queueAbandonedCart(tx: DbOrTx, env: AppEnv, order: OrderRow) {
  const items = await tx.select({ name: orderItems.productName }).from(orderItems).where(eq(orderItems.orderId, order.id))
  const unsub = await unsubscribeUrl(env, order.email)
  await queueEmail(tx, {
    to: order.email,
    kind: 'marketing',
    template: 'abandoned_cart',
    email: abandonedCartEmail({ checkoutUrl: `${env.NUXT_PUBLIC_SITE_URL}/bag`, items: items.map(i => i.name) }, env.NUXT_PUBLIC_SITE_URL, unsub.pageUrl),
    headers: { 'List-Unsubscribe': `<${unsub.oneClickUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    dedupeKey: `abandoned:${order.id}`,
  })
}

// ---- Admin: status changes, cancellations, refunds ---------------------------------------

export function assertTransition(from: OrderStatus, to: OrderStatus) {
  if (!ORDER_TRANSITIONS[from].includes(to)) throw new AppError('CONFLICT', `An order that is "${from}" can't become "${to}"`)
}

export async function changeOrderStatus(deps: { db: Db, env: AppEnv }, orderId: string, to: Exclude<OrderStatus, 'cancelled' | 'refunded' | 'paid' | 'pending_payment'>, actor: string, note?: string) {
  const { db, env } = deps
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update').limit(1)
    if (!order) throw new AppError('NOT_FOUND', 'Order not found')
    assertTransition(order.status, to)
    await tx.update(orders).set({ status: to, updatedAt: new Date(), version: sql`${orders.version} + 1` }).where(eq(orders.id, orderId))
    await logEvent(tx, orderId, order.status, to, actor, note)
    if (to === 'shipped' || to === 'delivered') {
      await queueEmail(tx, {
        to: order.email,
        kind: 'transactional',
        template: `order_${to}`,
        email: orderStatusEmail({ number: order.number, customerName: order.shippingAddress.fullName.split(' ')[0] ?? '', viewUrl: await orderViewUrl(env, orderId), status: to, note }, env.NUXT_PUBLIC_SITE_URL),
        dedupeKey: `order-${to}:${orderId}`,
      })
    }
    return { from: order.status, to }
  })
}

/**
 * Refund (full or partial). Calls the provider first, then records it. Restocks only the items the admin
 * says came back, and never more than was sold.
 */
export async function refundOrder(deps: { db: Db, env: AppEnv, provider: PaymentProvider }, orderId: string, input: { amountKobo: number, reason: string, restockItems: { orderItemId: string, quantity: number }[] }, actor: string, options: { cancel?: boolean } = {}) {
  const { db, env, provider } = deps
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  if (!order) throw new AppError('NOT_FOUND', 'Order not found')
  if (!['paid', 'fulfilled', 'shipped', 'delivered'].includes(order.status)) throw new AppError('CONFLICT', 'Only paid orders can be refunded')
  const remaining = order.totalKobo - order.refundedKobo
  if (input.amountKobo > remaining) throw new AppError('VALIDATION', `You can refund at most ${remaining / 100} naira`, { fields: { amountKobo: 'More than the amount left to refund' } })

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId))
  for (const r of input.restockItems) {
    const item = items.find(i => i.id === r.orderItemId)
    if (!item) throw new AppError('VALIDATION', 'Unknown order item')
    if (item.restockedQuantity + r.quantity > item.quantity) throw new AppError('VALIDATION', `Can't restock more ${item.productName} than were sold`)
  }

  const { providerReference } = await provider.refund({ reference: order.paymentReference, amountKobo: input.amountKobo })

  return db.transaction(async (tx) => {
    const [locked] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update').limit(1)
    if (!locked) throw new AppError('NOT_FOUND', 'Order not found')
    const refunded = locked.refundedKobo + input.amountKobo
    const full = refunded >= locked.totalKobo
    const nextStatus: OrderStatus = options.cancel ? 'cancelled' : full ? 'refunded' : locked.status
    for (const r of input.restockItems) {
      const item = items.find(i => i.id === r.orderItemId)
      if (!item?.variantId) continue
      await tx.update(productVariants).set({ stockAvailable: sql`${productVariants.stockAvailable} + ${r.quantity}` }).where(eq(productVariants.id, item.variantId))
      await tx.update(orderItems).set({ restockedQuantity: sql`${orderItems.restockedQuantity} + ${r.quantity}` }).where(eq(orderItems.id, item.id))
    }
    await tx.update(orders).set({ refundedKobo: refunded, status: nextStatus, updatedAt: new Date(), version: sql`${orders.version} + 1` }).where(eq(orders.id, orderId))
    await tx.insert(refunds).values({ orderId, amountKobo: input.amountKobo, reason: input.reason, restocked: input.restockItems.length > 0, providerReference, status: 'issued', actor })
    if (nextStatus !== locked.status) await logEvent(tx, orderId, locked.status, nextStatus, actor, input.reason)
    await queueEmail(tx, {
      to: locked.email,
      kind: 'transactional',
      template: 'order_refunded',
      email: refundEmail({ number: locked.number, customerName: locked.shippingAddress.fullName.split(' ')[0] ?? '', amountKobo: input.amountKobo, reason: input.reason, viewUrl: await orderViewUrl(env, orderId) }, env.NUXT_PUBLIC_SITE_URL),
    })
    return { refundedKobo: refunded, status: nextStatus }
  })
}

/**
 * Cancel. Unpaid: release the reservation. Paid but not shipped: full refund and restock everything.
 * Shipped orders can't be cancelled (use a refund after the return arrives).
 */
export async function cancelOrder(deps: { db: Db, env: AppEnv, provider: PaymentProvider }, orderId: string, reason: string, actor: string) {
  const { db } = deps
  const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1)
  if (!order) throw new AppError('NOT_FOUND', 'Order not found')
  assertTransition(order.status, 'cancelled')

  if (order.status === 'pending_payment') {
    await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.status, 'pending_payment'))).for('update').limit(1)
      if (!locked) throw new AppError('CONFLICT', 'The order changed. Please reload.')
      await releaseOrderStock(tx, orderId)
      await releaseRedemption(tx, orderId)
      await tx.update(orders).set({ status: 'cancelled', updatedAt: new Date() }).where(eq(orders.id, orderId))
      await logEvent(tx, orderId, 'pending_payment', 'cancelled', actor, reason)
    })
    return { status: 'cancelled' as const }
  }

  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId))
  const remaining = order.totalKobo - order.refundedKobo
  const restockItems = items.filter(i => i.quantity > i.restockedQuantity).map(i => ({ orderItemId: i.id, quantity: i.quantity - i.restockedQuantity }))
  if (remaining > 0) {
    await refundOrder(deps, orderId, { amountKobo: remaining, reason, restockItems }, actor, { cancel: true })
  }
  else {
    await db.transaction(async (tx) => {
      await tx.update(orders).set({ status: 'cancelled', updatedAt: new Date() }).where(eq(orders.id, orderId))
      await logEvent(tx, orderId, order.status, 'cancelled', actor, reason)
    })
  }
  return { status: 'cancelled' as const }
}
