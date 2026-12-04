import { z } from 'zod'
import { getMockTransaction, mockWebhookSecret, setMockTransaction, signWebhook } from '../../../services/payments'
import type { KVBinding } from '../../../types/cloudflare'

const bodySchema = z.object({ outcome: z.enum(['success', 'failed']) })

/**
 * Demo checkout: records the outcome, then (on success) sends itself a signed `charge.success` webhook,
 * exactly like Paystack would, so the real webhook handler is what marks the order paid.
 */
export default defineApiHandler(async (event) => {
  const env = useEnv(event)
  if (env.paymentsMode !== 'mock') throw new AppError('NOT_FOUND', 'Not found')
  await rateLimit(event, 'demo-pay', { max: 20, windowSeconds: 600 })
  const reference = paramValid(event, 'reference', z.string().min(8).max(60).regex(/^[A-Z0-9_-]+$/i))
  const { outcome } = await readValid(event, bodySchema)
  const kv = cloudflareEnv(event).KV as KVBinding
  const txn = await getMockTransaction(kv, reference)
  if (!txn) throw new AppError('NOT_FOUND', 'This payment link has expired')
  if (txn.status !== 'pending') return { redirectUrl: txn.callbackUrl }

  await setMockTransaction(kv, reference, { ...txn, status: outcome })
  if (outcome === 'success') {
    const body = JSON.stringify({ event: 'charge.success', data: { id: `demo_${reference}`, reference, amount: txn.amountKobo, currency: 'NGN', status: 'success' } })
    const signature = await signWebhook(await mockWebhookSecret(env), body)
    // Delivered in the background, like a real webhook: the customer may land on the confirmation page first.
    event.waitUntil($fetch('/api/webhooks/paystack', { method: 'POST', body, headers: { 'content-type': 'application/json', 'paystack-signature': signature } }).catch(error => console.error('[demo-pay] webhook failed', error)))
  }
  return { redirectUrl: txn.callbackUrl }
})
