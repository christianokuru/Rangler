import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { paymentEvents } from '../../db/schema'
import { verifyWebhookSignature } from '../../services/payments'
import { confirmPayment } from '../../services/orders'

const eventSchema = z.object({
  event: z.string().max(60),
  data: z.object({
    id: z.union([z.number(), z.string()]).optional(),
    reference: z.string().max(100).optional(),
    amount: z.number().int().optional(),
  }).passthrough(),
})

/**
 * Paystack webhook. The ONLY place an order becomes paid:
 * 1) verify the signature on the raw body, 2) store the event id (repeats are ignored),
 * 3) re-check the charge with the Verify Transaction API, 4) confirm amount and mark paid.
 */
export default defineApiHandler(async (event) => {
  const raw = (await readRawBody(event, 'utf8')) ?? ''
  if (raw.length > 64_000) throw createError({ statusCode: 413, statusMessage: 'Payload too large' })
  const provider = usePaymentProvider(event)
  const valid = await verifyWebhookSignature(provider, raw, {
    signature: getRequestHeader(event, 'paystack-signature'),
    legacy: getRequestHeader(event, 'x-paystack-signature'),
  })
  if (!valid) {
    console.warn('[webhook] rejected: bad or stale signature')
    throw createError({ statusCode: 401, statusMessage: 'Invalid signature' })
  }

  let body: unknown
  try {
    body = JSON.parse(raw)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON' })
  }
  const parsed = eventSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Unexpected payload' })
  const { event: type, data } = parsed.data
  const db = useDb(event)
  const eventKey = `${type}:${data.id ?? data.reference ?? 'none'}`

  const [stored] = await db.insert(paymentEvents).values({ provider: provider.name, eventKey, type, reference: data.reference ?? null, amountKobo: data.amount ?? null, outcome: 'received' })
    .onConflictDoNothing({ target: [paymentEvents.provider, paymentEvents.eventKey] }).returning({ id: paymentEvents.id })
  if (!stored) return { received: true, duplicate: true }

  let outcome = 'ignored'
  if (type === 'charge.success' && data.reference) {
    const verified = await provider.verify(data.reference)
    if (verified.status !== 'success' || verified.currency !== 'NGN') outcome = `verify_${verified.status}`
    else outcome = await confirmPayment({ db, env: useEnv(event), provider }, data.reference, verified.amountKobo)
    if (outcome === 'paid') event.waitUntil(flushOutbox(event))
  }
  await db.update(paymentEvents).set({ outcome }).where(eq(paymentEvents.id, stored.id))
  if (outcome === 'amount_mismatch') console.error(`[webhook] amount mismatch for ${data.reference}`)
  return { received: true }
})
