import { and, asc, count, desc, eq, gte, ilike, inArray, lt, lte, or, sql, sum } from 'drizzle-orm'
import { analyticsEvents, auditLog, discountCodes, orderEvents, orderItems, orders, productVariants, products, refunds } from '../db/schema'
import type { DbOrTx } from '../utils/db'
import { AppError } from '../utils/errors'
import { ANALYTICS_EVENTS, LOW_STOCK_THRESHOLD, ORDER_STATUSES } from '../../shared/utils/constants'

const PAID_STATUSES = ['paid', 'fulfilled', 'shipped', 'delivered'] as const

export async function dashboard(db: DbOrTx, now = new Date()) {
  const since = (days: number) => new Date(now.getTime() - days * 86_400_000)
  const sales = async (days: number) => {
    const [row] = await db.select({ revenue: sum(orders.totalKobo), orders: count() }).from(orders)
      .where(and(inArray(orders.status, [...PAID_STATUSES]), gte(orders.paidAt, since(days))))
    return { revenueKobo: Number(row?.revenue ?? 0), orders: row?.orders ?? 0 }
  }
  const [today, week, month, byStatus, lowStock, funnel, daily] = await Promise.all([
    sales(1),
    sales(7),
    sales(30),
    db.select({ status: orders.status, count: count() }).from(orders).groupBy(orders.status),
    db.select({ sku: productVariants.sku, product: products.name, productId: products.id, stock: productVariants.stockAvailable })
      .from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(eq(productVariants.isActive, true), eq(products.status, 'active'), lte(productVariants.stockAvailable, LOW_STOCK_THRESHOLD)))
      .orderBy(asc(productVariants.stockAvailable)).limit(10),
    db.select({ event: analyticsEvents.event, count: count() }).from(analyticsEvents).where(gte(analyticsEvents.createdAt, since(30))).groupBy(analyticsEvents.event),
    db.select({ day: sql<string>`to_char(${orders.paidAt} AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD')`, revenue: sum(orders.totalKobo) })
      .from(orders).where(and(inArray(orders.status, [...PAID_STATUSES]), gte(orders.paidAt, since(14))))
      .groupBy(sql`1`).orderBy(sql`1`),
  ])
  return {
    sales: { today, week, month },
    byStatus: Object.fromEntries(ORDER_STATUSES.map(s => [s, byStatus.find(b => b.status === s)?.count ?? 0])),
    lowStock,
    funnel: ANALYTICS_EVENTS.map(e => ({ event: e, count: funnel.find(f => f.event === e)?.count ?? 0 })),
    daily: daily.map(d => ({ day: d.day, revenueKobo: Number(d.revenue ?? 0) })),
  }
}

export async function adminListOrders(db: DbOrTx, query: { cursor?: string, limit: number, status?: string, q?: string }) {
  const status = query.status && (ORDER_STATUSES as readonly string[]).includes(query.status) ? query.status as typeof ORDER_STATUSES[number] : undefined
  const q = query.q?.replace(/[\\%_]/g, '\\$&')
  const rows = await db.select({ id: orders.id, number: orders.number, status: orders.status, email: orders.email, name: sql<string>`${orders.shippingAddress}->>'fullName'`, totalKobo: orders.totalKobo, createdAt: orders.createdAt, zone: orders.zone })
    .from(orders)
    .where(and(
      status ? eq(orders.status, status) : undefined,
      q ? or(ilike(orders.number, `%${q}%`), ilike(orders.email, `%${q}%`)) : undefined,
      query.cursor ? lt(orders.createdAt, new Date(query.cursor)) : undefined,
    ))
    .orderBy(desc(orders.createdAt)).limit(query.limit + 1)
  const page = rows.slice(0, query.limit)
  return { items: page, nextCursor: rows.length > query.limit ? page[page.length - 1]?.createdAt.toISOString() ?? null : null }
}

export async function adminGetOrder(db: DbOrTx, id: string) {
  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1)
  if (!order) throw new AppError('NOT_FOUND', 'Order not found')
  const [items, events, refundRows] = await Promise.all([
    db.select().from(orderItems).where(eq(orderItems.orderId, id)),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, id)).orderBy(asc(orderEvents.createdAt)),
    db.select().from(refunds).where(eq(refunds.orderId, id)).orderBy(asc(refunds.createdAt)),
  ])
  return { ...order, items, events, refunds: refundRows }
}

export async function adminListAudit(db: DbOrTx, query: { cursor?: string, limit: number }) {
  const rows = await db.select().from(auditLog)
    .where(query.cursor ? lt(auditLog.createdAt, new Date(query.cursor)) : undefined)
    .orderBy(desc(auditLog.createdAt)).limit(query.limit + 1)
  const page = rows.slice(0, query.limit)
  return { items: page, nextCursor: rows.length > query.limit ? page[page.length - 1]?.createdAt.toISOString() ?? null : null }
}

export async function adminListDiscounts(db: DbOrTx) {
  return db.select().from(discountCodes).orderBy(desc(discountCodes.createdAt)).limit(200)
}

export async function recordAnalytics(db: DbOrTx, input: { event: string, productId?: string | null, valueKobo?: number | null }) {
  await db.insert(analyticsEvents).values({ event: input.event, productId: input.productId ?? null, valueKobo: input.valueKobo ?? null })
}
