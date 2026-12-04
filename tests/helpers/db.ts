import { sql } from 'drizzle-orm'
import { createNodeDb } from '../../scripts/lib/node-db'
import * as schema from '../../server/db/schema'
import type { AppEnv } from '../../server/utils/env'
import type { PaymentProvider, VerifiedTransaction } from '../../server/services/payments'

const url = process.env.TEST_DATABASE_URL
if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env)')
if (!/_test\b/.test(url)) throw new Error('Refusing to run destructive tests on a database whose name does not end in _test')

export const { db, close } = await createNodeDb(url)

export async function resetDb() {
  await db.execute(sql`TRUNCATE ${sql.raw(['analytics_events', 'audit_log', 'data_requests', 'email_outbox', 'consents', 'reviews', 'discount_redemptions', 'discount_codes', 'refunds', 'payment_events', 'stock_reservations', 'order_events', 'order_items', 'orders', 'addresses', 'cart_items', 'carts', 'product_images', 'product_variants', 'products', 'categories', 'rate_limit', 'two_factor', 'verification', 'account', 'session', '"user"'].join(', '))} CASCADE`)
}

export const testEnv: AppEnv = {
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
  BETTER_AUTH_URL: 'http://localhost:3100',
  EMAIL_FROM: 'Ringler <orders@ringler.test>',
  EMAIL_MARKETING_FROM: 'Ringler <hello@ringler.test>',
  CART_COOKIE_SECRET: 'cart-secret-cart-secret-cart-secret-123',
  UNSUBSCRIBE_TOKEN_SECRET: 'unsub-secret-unsub-secret-unsub-secret-1',
  ORDER_TOKEN_SECRET: 'order-secret-order-secret-order-secret-1',
  NUXT_PUBLIC_SITE_URL: 'http://localhost:3100',
  DEV_MAILBOX: '1',
  paymentsMode: 'mock',
  isProduction: false,
} as AppEnv

/** In-memory payment provider: records calls; `charges` decides what Verify returns. */
export function fakeProvider() {
  const charges = new Map<string, VerifiedTransaction>()
  const refunds: { reference: string, amountKobo: number }[] = []
  const provider: PaymentProvider = {
    name: 'mock',
    async initialize({ reference }) {
      return { authorizationUrl: `http://pay.test/${reference}` }
    },
    async verify(reference) {
      return charges.get(reference) ?? { status: 'unknown', amountKobo: 0, currency: 'NGN', reference }
    },
    async refund({ reference, amountKobo }) {
      refunds.push({ reference, amountKobo })
      return { providerReference: `r-${refunds.length}` }
    },
    async webhookSecret() {
      return 'whsec_test'
    },
    legacySecret() {
      return 'sk_test_legacy'
    },
  }
  return { provider, charges, refunds }
}

/** One category, one product, variants with the given stock and price (naira). */
export async function seedProduct(opts: { stock?: number[], priceNaira?: number } = {}) {
  const stock = opts.stock ?? [5]
  const [category] = await db.insert(schema.categories).values({ slug: `cat-${crypto.randomUUID().slice(0, 6)}`, name: 'Engagement rings' }).returning()
  const [product] = await db.insert(schema.products).values({ slug: `ring-${crypto.randomUUID().slice(0, 6)}`, name: 'The Test', categoryId: category!.id, status: 'active', fromPriceKobo: (opts.priceNaira ?? 500_000) * 100 }).returning()
  const variants = await db.insert(schema.productVariants).values(stock.map((s, i) => ({
    productId: product!.id,
    sku: `TEST-${crypto.randomUUID().slice(0, 8)}-${i}`,
    metal: 'yellow-gold',
    caratLabel: '1.0',
    size: String(5 + i),
    priceKobo: (opts.priceNaira ?? 500_000) * 100,
    stockAvailable: s,
  }))).returning()
  return { category: category!, product: product!, variants }
}

export function checkoutInput(overrides: Record<string, unknown> = {}) {
  return {
    email: 'buyer@example.com',
    address: { fullName: 'Ada Obi', phone: '+2348031234567', line1: '1 Test Street', area: 'Yaba', zone: 'mainland' as const },
    saveAddress: false,
    plainPackaging: true,
    marketingOptIn: false,
    acceptTerms: true as const,
    expectedTotalKobo: 0,
    idempotencyKey: crypto.randomUUID(),
    ...overrides,
  }
}
