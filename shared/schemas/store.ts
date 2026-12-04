import { z } from 'zod'
import { DELIVERY_ZONE_CODES } from '../utils/shipping'
import { MAX_QTY_PER_LINE, METALS, SHAPES } from '../utils/constants'
import { cleanText, emailSchema, optionalText, phoneSchema, text, uuidSchema } from './common'

// ---- Catalogue ---------------------------------------------------------------------------

export const SORTS = ['featured', 'price-asc', 'price-desc', 'newest'] as const

export const catalogueQuery = z.object({
  category: z.string().max(60).regex(/^[a-z0-9-]+$/).optional(),
  shape: z.enum(SHAPES).optional(),
  metal: z.enum(METALS.map(m => m.code) as [string, ...string[]]).optional(),
  minPrice: z.coerce.number().int().min(0).max(1e12).optional(),
  maxPrice: z.coerce.number().int().min(0).max(1e12).optional(),
  sort: z.enum(SORTS).default('featured'),
  q: z.string().max(80).transform(cleanText).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(48).default(12),
})
export type CatalogueQuery = z.infer<typeof catalogueQuery>

export const searchQuery = z.object({
  q: z.string().max(80).transform(cleanText).pipe(z.string().min(1).max(80)),
  limit: z.coerce.number().int().min(1).max(12).default(6),
})

// ---- Cart --------------------------------------------------------------------------------

export const quantitySchema = z.number({ error: 'Quantity must be a number' })
  .int('Quantity must be a whole number')
  .min(1, 'Quantity must be at least 1')
  .max(MAX_QTY_PER_LINE, `You can buy up to ${MAX_QTY_PER_LINE} of each ring`)

export const addToCartSchema = z.object({
  variantId: uuidSchema,
  quantity: quantitySchema.default(1),
})

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(MAX_QTY_PER_LINE),
})

export const discountCodeSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(32).regex(/^[A-Z0-9-]+$/, 'Codes use letters, numbers and dashes only'),
})

// ---- Checkout ----------------------------------------------------------------------------

export const addressSchema = z.object({
  fullName: text(120),
  phone: phoneSchema,
  line1: text(200, 3),
  line2: optionalText(200),
  area: text(80),
  landmark: optionalText(120),
  zone: z.enum(DELIVERY_ZONE_CODES, { error: 'Choose a delivery area' }),
})
export type AddressInput = z.infer<typeof addressSchema>

export const checkoutSchema = z.object({
  email: emailSchema,
  address: addressSchema,
  saveAddress: z.boolean().default(false),
  plainPackaging: z.boolean().default(true),
  marketingOptIn: z.boolean().default(false),
  acceptTerms: z.literal(true, { error: 'Please accept the terms of sale' }),
  /** The total the customer saw. If the server's total differs, checkout stops and shows the change. */
  expectedTotalKobo: z.number().int().min(0),
  idempotencyKey: uuidSchema,
}).strict()
export type CheckoutInput = z.infer<typeof checkoutSchema>

// ---- Account -----------------------------------------------------------------------------

export const marketingToggleSchema = z.object({ subscribed: z.boolean() })

export const reviewSchema = z.object({
  orderId: uuidSchema,
  productId: uuidSchema,
  rating: z.number().int().min(1).max(5),
  title: text(80),
  body: text(1500, 10),
})

export const unsubscribeSchema = z.object({
  token: z.string().min(20).max(400),
  action: z.enum(['unsubscribe', 'resubscribe']).default('unsubscribe'),
})

export const orderLookupSchema = z.object({
  id: uuidSchema,
  t: z.string().min(20).max(200).optional(),
})

export { emailSchema }
