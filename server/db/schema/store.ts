import { sql } from 'drizzle-orm'
import { bigint, boolean, check, index, integer, jsonb, pgEnum, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { ORDER_STATUSES } from '../../../shared/utils/constants'
import { user } from './auth'

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })
const money = (name: string) => bigint(name, { mode: 'number' })
const id = () => uuid('id').primaryKey().defaultRandom()
const createdAt = () => ts('created_at').notNull().defaultNow()
const updatedAt = () => ts('updated_at').notNull().defaultNow()

export const productStatus = pgEnum('product_status', ['draft', 'active', 'archived'])
export const orderStatus = pgEnum('order_status', ORDER_STATUSES)
export const discountType = pgEnum('discount_type', ['percent', 'fixed'])
export const emailKind = pgEnum('email_kind', ['transactional', 'marketing'])
export const emailStatus = pgEnum('email_status', ['pending', 'sent', 'failed', 'cancelled'])
export const reviewStatus = pgEnum('review_status', ['pending', 'approved', 'rejected'])

// ---- Catalogue ---------------------------------------------------------------------------

export const categories = pgTable('categories', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  position: smallint('position').notNull().default(0),
  createdAt: createdAt(),
})

export const products = pgTable('products', {
  id: id(),
  slug: text('slug').notNull(),
  name: text('name').notNull(),
  subtitle: text('subtitle'),
  description: text('description').notNull().default(''),
  categoryId: uuid('category_id').notNull().references(() => categories.id),
  status: productStatus('status').notNull().default('draft'),
  shape: text('shape'),
  details: jsonb('details').$type<{ label: string, value: string }[]>().notNull().default([]),
  pairProductId: uuid('pair_product_id'),
  featured: boolean('featured').notNull().default(false),
  /** Lowest active variant price, kept in sync by the catalogue service for sorting/filtering. */
  fromPriceKobo: money('from_price_kobo').notNull().default(0),
  version: integer('version').notNull().default(1),
  deletedAt: ts('deleted_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  uniqueIndex('products_slug_uq').on(t.slug),
  index('products_category_status_idx').on(t.categoryId, t.status),
  index('products_from_price_idx').on(t.fromPriceKobo),
  index('products_created_idx').on(t.createdAt),
  index('products_name_trgm_idx').using('gin', sql`${t.name} gin_trgm_ops`),
])

export const productVariants = pgTable('product_variants', {
  id: id(),
  productId: uuid('product_id').notNull().references(() => products.id),
  sku: text('sku').notNull().unique(),
  metal: text('metal').notNull(),
  caratLabel: text('carat_label'),
  size: text('size').notNull(),
  priceKobo: money('price_kobo').notNull(),
  compareAtKobo: money('compare_at_kobo'),
  stockAvailable: integer('stock_available').notNull().default(0),
  stockReserved: integer('stock_reserved').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('variants_product_idx').on(t.productId),
  check('variants_stock_nonneg', sql`${t.stockAvailable} >= 0 AND ${t.stockReserved} >= 0`),
  check('variants_price_pos', sql`${t.priceKobo} > 0`),
])

export const productImages = pgTable('product_images', {
  id: id(),
  productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  /** `r2:<key>` for uploads, or an allow-listed https URL for seed photography. */
  src: text('src').notNull(),
  alt: text('alt').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  position: smallint('position').notNull().default(0),
  createdAt: createdAt(),
}, t => [index('images_product_idx').on(t.productId, t.position)])

// ---- Cart --------------------------------------------------------------------------------

export const carts = pgTable('carts', {
  id: id(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  discountCode: text('discount_code'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [uniqueIndex('carts_user_uq').on(t.userId), index('carts_updated_idx').on(t.updatedAt)])

export const cartItems = pgTable('cart_items', {
  id: id(),
  cartId: uuid('cart_id').notNull().references(() => carts.id, { onDelete: 'cascade' }),
  variantId: uuid('variant_id').notNull().references(() => productVariants.id, { onDelete: 'cascade' }),
  quantity: integer('quantity').notNull(),
  /** Price when added, so the UI can point out a price change before payment. */
  priceSeenKobo: money('price_seen_kobo').notNull(),
  createdAt: createdAt(),
}, t => [
  uniqueIndex('cart_items_cart_variant_uq').on(t.cartId, t.variantId),
  check('cart_items_qty_pos', sql`${t.quantity} > 0`),
])

// ---- Customers ---------------------------------------------------------------------------

export const addresses = pgTable('addresses', {
  id: id(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  line1: text('line1').notNull(),
  line2: text('line2'),
  area: text('area').notNull(),
  landmark: text('landmark'),
  zone: text('zone').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: createdAt(),
}, t => [index('addresses_user_idx').on(t.userId)])

// ---- Orders ------------------------------------------------------------------------------

export interface AddressSnapshot {
  fullName: string
  phone: string
  line1: string
  line2?: string
  area: string
  landmark?: string
  zone: string
}

export const orders = pgTable('orders', {
  id: id(),
  number: text('number').notNull().unique(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  email: text('email').notNull(),
  status: orderStatus('status').notNull().default('pending_payment'),
  shippingAddress: jsonb('shipping_address').$type<AddressSnapshot>().notNull(),
  zone: text('zone').notNull(),
  subtotalKobo: money('subtotal_kobo').notNull(),
  discountKobo: money('discount_kobo').notNull().default(0),
  shippingKobo: money('shipping_kobo').notNull(),
  totalKobo: money('total_kobo').notNull(),
  vatKobo: money('vat_kobo').notNull(),
  refundedKobo: money('refunded_kobo').notNull().default(0),
  currency: text('currency').notNull().default('NGN'),
  discountCode: text('discount_code'),
  plainPackaging: boolean('plain_packaging').notNull().default(true),
  paymentReference: text('payment_reference').notNull().unique(),
  paymentAuthorizationUrl: text('payment_authorization_url'),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  /** The cart the order came from, so its lines can be cleared once payment is confirmed. */
  cartId: uuid('cart_id'),
  reservationExpiresAt: ts('reservation_expires_at'),
  paidAt: ts('paid_at'),
  anonymisedAt: ts('anonymised_at'),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  index('orders_user_created_idx').on(t.userId, t.createdAt),
  index('orders_email_idx').on(t.email),
  index('orders_status_created_idx').on(t.status, t.createdAt),
  index('orders_created_idx').on(t.createdAt),
  check('orders_total_nonneg', sql`${t.totalKobo} >= 0`),
])

export const orderItems = pgTable('order_items', {
  id: id(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
  productName: text('product_name').notNull(),
  variantLabel: text('variant_label').notNull(),
  sku: text('sku').notNull(),
  imageSrc: text('image_src'),
  unitPriceKobo: money('unit_price_kobo').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotalKobo: money('line_total_kobo').notNull(),
  restockedQuantity: integer('restocked_quantity').notNull().default(0),
}, t => [index('order_items_order_idx').on(t.orderId), index('order_items_variant_idx').on(t.variantId)])

export const orderEvents = pgTable('order_events', {
  id: id(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  fromStatus: orderStatus('from_status'),
  toStatus: orderStatus('to_status').notNull(),
  actor: text('actor').notNull(),
  note: text('note'),
  createdAt: createdAt(),
}, t => [index('order_events_order_idx').on(t.orderId, t.createdAt)])

export const stockReservations = pgTable('stock_reservations', {
  id: id(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  variantId: uuid('variant_id').notNull().references(() => productVariants.id),
  quantity: integer('quantity').notNull(),
  expiresAt: ts('expires_at').notNull(),
  releasedAt: ts('released_at'),
  consumedAt: ts('consumed_at'),
  createdAt: createdAt(),
}, t => [
  index('reservations_open_idx').on(t.expiresAt).where(sql`${t.releasedAt} IS NULL AND ${t.consumedAt} IS NULL`),
  index('reservations_order_idx').on(t.orderId),
])

export const paymentEvents = pgTable('payment_events', {
  id: id(),
  provider: text('provider').notNull(),
  eventKey: text('event_key').notNull(),
  type: text('type').notNull(),
  reference: text('reference'),
  amountKobo: money('amount_kobo'),
  outcome: text('outcome').notNull(),
  createdAt: createdAt(),
}, t => [uniqueIndex('payment_events_provider_key_uq').on(t.provider, t.eventKey), index('payment_events_reference_idx').on(t.reference)])

export const refunds = pgTable('refunds', {
  id: id(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  amountKobo: money('amount_kobo').notNull(),
  reason: text('reason').notNull(),
  restocked: boolean('restocked').notNull().default(false),
  providerReference: text('provider_reference'),
  status: text('status').notNull(),
  actor: text('actor').notNull(),
  createdAt: createdAt(),
}, t => [index('refunds_order_idx').on(t.orderId)])

// ---- Discounts ---------------------------------------------------------------------------

export const discountCodes = pgTable('discount_codes', {
  id: id(),
  code: text('code').notNull().unique(),
  type: discountType('type').notNull(),
  value: integer('value').notNull(),
  minSubtotalKobo: money('min_subtotal_kobo').notNull().default(0),
  maxRedemptions: integer('max_redemptions'),
  redemptionCount: integer('redemption_count').notNull().default(0),
  startsAt: ts('starts_at'),
  endsAt: ts('ends_at'),
  active: boolean('active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [check('discount_value_pos', sql`${t.value} > 0`)])

export const discountRedemptions = pgTable('discount_redemptions', {
  id: id(),
  discountCodeId: uuid('discount_code_id').notNull().references(() => discountCodes.id),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }).unique(),
  createdAt: createdAt(),
})

// ---- Reviews -----------------------------------------------------------------------------

export const reviews = pgTable('reviews', {
  id: id(),
  productId: uuid('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  rating: smallint('rating').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  status: reviewStatus('status').notNull().default('pending'),
  createdAt: createdAt(),
}, t => [
  index('reviews_product_status_idx').on(t.productId, t.status, t.createdAt),
  uniqueIndex('reviews_order_product_uq').on(t.orderId, t.productId),
  check('reviews_rating_range', sql`${t.rating} BETWEEN 1 AND 5`),
])

// ---- Privacy, email, audit ---------------------------------------------------------------

export const consents = pgTable('consents', {
  id: id(),
  email: text('email').notNull(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  purpose: text('purpose').notNull(),
  granted: boolean('granted').notNull(),
  source: text('source').notNull(),
  createdAt: createdAt(),
}, t => [index('consents_email_purpose_idx').on(t.email, t.purpose, t.createdAt)])

export const emailOutbox = pgTable('email_outbox', {
  id: id(),
  toEmail: text('to_email').notNull(),
  kind: emailKind('kind').notNull(),
  template: text('template').notNull(),
  subject: text('subject').notNull(),
  html: text('html').notNull(),
  textBody: text('text_body').notNull(),
  headers: jsonb('headers').$type<Record<string, string>>().notNull().default({}),
  dedupeKey: text('dedupe_key').unique(),
  status: emailStatus('status').notNull().default('pending'),
  attempts: smallint('attempts').notNull().default(0),
  lastError: text('last_error'),
  sendAfter: ts('send_after').notNull().defaultNow(),
  sentAt: ts('sent_at'),
  createdAt: createdAt(),
}, t => [index('outbox_pending_idx').on(t.sendAfter).where(sql`${t.status} = 'pending'`), index('outbox_to_idx').on(t.toEmail)])

export const dataRequests = pgTable('data_requests', {
  id: id(),
  userId: text('user_id'),
  email: text('email').notNull(),
  type: text('type').notNull(),
  status: text('status').notNull(),
  createdAt: createdAt(),
  completedAt: ts('completed_at'),
})

export const auditLog = pgTable('audit_log', {
  id: id(),
  actorUserId: text('actor_user_id'),
  actorEmail: text('actor_email'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  changes: jsonb('changes').$type<Record<string, unknown>>(),
  createdAt: createdAt(),
}, t => [index('audit_created_idx').on(t.createdAt), index('audit_entity_idx').on(t.entityType, t.entityId)])

export const analyticsEvents = pgTable('analytics_events', {
  id: id(),
  event: text('event').notNull(),
  productId: uuid('product_id'),
  valueKobo: money('value_kobo'),
  createdAt: createdAt(),
}, t => [index('analytics_event_created_idx').on(t.event, t.createdAt)])
