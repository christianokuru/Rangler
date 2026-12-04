import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { orders } from '../../../db/schema'
import { getMockTransaction } from '../../../services/payments'
import type { KVBinding } from '../../../types/cloudflare'

/** Demo payment page data. Exists only in mock payments mode. */
export default defineApiHandler(async (event) => {
  if (useEnv(event).paymentsMode !== 'mock') throw new AppError('NOT_FOUND', 'Not found')
  const reference = paramValid(event, 'reference', z.string().min(8).max(60).regex(/^[A-Z0-9_-]+$/i))
  const txn = await getMockTransaction(cloudflareEnv(event).KV as KVBinding, reference)
  if (!txn) throw new AppError('NOT_FOUND', 'This payment link has expired')
  const [order] = await useDb(event).select({ number: orders.number, totalKobo: orders.totalKobo, status: orders.status }).from(orders).where(eq(orders.paymentReference, reference)).limit(1)
  if (!order) throw new AppError('NOT_FOUND', 'Order not found')
  return { number: order.number, amountKobo: txn.amountKobo, status: txn.status, orderStatus: order.status }
})
