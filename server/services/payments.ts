/**
 * Payment provider adapter: Paystack (test mode) or the built-in demo provider ("mock").
 * Both go through the same signed-webhook path, so the order flow is identical.
 */
import type { AppEnv } from '../utils/env'
import type { KVBinding } from '../types/cloudflare'
import { hmacHex, safeEqual } from '../utils/crypto'
import { AppError } from '../utils/errors'

const PAYSTACK_API = 'https://api.paystack.co'
const SIGNATURE_TOLERANCE_SECONDS = 300

export interface VerifiedTransaction {
  status: 'success' | 'failed' | 'abandoned' | 'pending' | 'reversed' | 'unknown'
  amountKobo: number
  currency: string
  reference: string
}

export interface PaymentProvider {
  readonly name: 'paystack' | 'mock'
  initialize(input: { email: string, amountKobo: number, reference: string, callbackUrl: string, orderId: string }): Promise<{ authorizationUrl: string }>
  verify(reference: string): Promise<VerifiedTransaction>
  refund(input: { reference: string, amountKobo: number }): Promise<{ providerReference: string }>
  webhookSecret(): Promise<string | null>
  legacySecret(): string | null
}

async function paystackRequest<T>(env: AppEnv, path: string, init: { method: 'GET' | 'POST', body?: unknown }): Promise<T> {
  const res = await fetch(`${PAYSTACK_API}${path}`, {
    method: init.method,
    headers: { 'Authorization': `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(10_000),
  })
  const json = await res.json().catch(() => null) as { status?: boolean, message?: string, data?: T } | null
  if (!res.ok || !json?.status || !json.data) {
    console.error(`[paystack] ${init.method} ${path.split('/').slice(0, 3).join('/')} failed: ${res.status} ${json?.message ?? ''}`)
    throw new AppError('PAYMENT_ERROR', 'Our payment partner didn’t respond. Nothing was charged. Please try again.')
  }
  return json.data
}

function paystackProvider(env: AppEnv): PaymentProvider {
  return {
    name: 'paystack',
    async initialize({ email, amountKobo, reference, callbackUrl, orderId }) {
      const data = await paystackRequest<{ authorization_url: string }>(env, '/transaction/initialize', {
        method: 'POST',
        body: { email, amount: amountKobo, currency: 'NGN', reference, callback_url: callbackUrl, metadata: { order_id: orderId } },
      })
      return { authorizationUrl: data.authorization_url }
    },
    async verify(reference) {
      const data = await paystackRequest<{ status: string, amount: number, currency: string, reference: string }>(env, `/transaction/verify/${encodeURIComponent(reference)}`, { method: 'GET' })
      const known = ['success', 'failed', 'abandoned', 'pending', 'reversed'] as const
      return {
        status: (known as readonly string[]).includes(data.status) ? data.status as VerifiedTransaction['status'] : 'unknown',
        amountKobo: data.amount,
        currency: data.currency,
        reference: data.reference,
      }
    },
    async refund({ reference, amountKobo }) {
      const data = await paystackRequest<{ id: number }>(env, '/refund', { method: 'POST', body: { transaction: reference, amount: amountKobo } })
      return { providerReference: String(data.id) }
    },
    async webhookSecret() {
      return env.PAYSTACK_WEBHOOK_SECRET ?? null
    },
    legacySecret() {
      return env.PAYSTACK_SECRET_KEY ?? null
    },
  }
}

export interface MockTransaction {
  status: VerifiedTransaction['status']
  amountKobo: number
  email: string
  callbackUrl: string
  orderId: string
}

const mockKey = (reference: string) => `mockpay:${reference}`

/** Demo provider: a payment page on our own site. Clearly labelled; no money moves. */
function mockProvider(env: AppEnv, kv: KVBinding | undefined): PaymentProvider {
  if (!kv) throw new Error('Mock payments need the KV binding')
  return {
    name: 'mock',
    async initialize({ email, amountKobo, reference, callbackUrl, orderId }) {
      const txn: MockTransaction = { status: 'pending', amountKobo, email, callbackUrl, orderId }
      await kv.put(mockKey(reference), JSON.stringify(txn), { expirationTtl: 60 * 60 * 24 * 7 })
      return { authorizationUrl: `${env.NUXT_PUBLIC_SITE_URL}/pay/demo/${encodeURIComponent(reference)}` }
    },
    async verify(reference) {
      const raw = await kv.get(mockKey(reference))
      if (!raw) return { status: 'unknown', amountKobo: 0, currency: 'NGN', reference }
      const txn = JSON.parse(raw) as MockTransaction
      return { status: txn.status, amountKobo: txn.amountKobo, currency: 'NGN', reference }
    },
    async refund({ reference }) {
      return { providerReference: `mock-refund-${reference}` }
    },
    async webhookSecret() {
      return mockWebhookSecret(env)
    },
    legacySecret() {
      return null
    },
  }
}

export async function mockWebhookSecret(env: AppEnv): Promise<string> {
  return `whsec_mock_${(await hmacHex(env.ORDER_TOKEN_SECRET, 'mock-webhook')).slice(0, 40)}`
}

export async function getMockTransaction(kv: KVBinding, reference: string): Promise<MockTransaction | null> {
  const raw = await kv.get(mockKey(reference))
  return raw ? JSON.parse(raw) as MockTransaction : null
}

export async function setMockTransaction(kv: KVBinding, reference: string, txn: MockTransaction) {
  await kv.put(mockKey(reference), JSON.stringify(txn), { expirationTtl: 60 * 60 * 24 * 7 })
}

export function paymentProvider(env: AppEnv, kv?: KVBinding): PaymentProvider {
  return env.paymentsMode === 'paystack' ? paystackProvider(env) : mockProvider(env, kv)
}

/**
 * Verifies a webhook. New Paystack scheme: `Paystack-Signature: t=<unix>,v1=<kid>:<hex>` where hex is
 * HMAC-SHA512 of `${t}.${rawBody}` with the whsec_ secret, within ±5 minutes. Legacy scheme:
 * `x-paystack-signature` = HMAC-SHA512 of the raw body with the secret key.
 */
export async function verifyWebhookSignature(provider: PaymentProvider, rawBody: string, headers: { signature?: string | null, legacy?: string | null }, now = Date.now()): Promise<boolean> {
  const secret = await provider.webhookSecret()
  if (headers.signature && secret) {
    const parts = headers.signature.split(',').map(p => p.trim())
    const t = parts.find(p => p.startsWith('t='))?.slice(2)
    const timestamp = Number(t)
    if (!t || !Number.isInteger(timestamp) || Math.abs(now / 1000 - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false
    const expected = await hmacHex(secret, `${t}.${rawBody}`, 'SHA-512')
    const candidates = parts.filter(p => p.startsWith('v1=')).map(p => p.slice(3)).map(v => (v.includes(':') ? v.slice(v.indexOf(':') + 1) : v))
    // Compare against every v1 (several are sent while a secret is being rotated).
    let matched = false
    for (const candidate of candidates) matched = safeEqual(candidate.toLowerCase(), expected) || matched
    return matched
  }
  const legacySecret = provider.legacySecret()
  if (headers.legacy && legacySecret) {
    return safeEqual(headers.legacy.toLowerCase(), await hmacHex(legacySecret, rawBody, 'SHA-512'))
  }
  return false
}

/** Builds a signature header in the new format (used by the demo provider to sign its own webhooks, and by tests). */
export async function signWebhook(secret: string, rawBody: string, at = Date.now()): Promise<string> {
  const t = Math.floor(at / 1000)
  return `t=${t},v1=whk_demo:${await hmacHex(secret, `${t}.${rawBody}`, 'SHA-512')}`
}
