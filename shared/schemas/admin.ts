import { z } from 'zod'
import { METALS, ORDER_STATUSES, RING_SIZES, SHAPES } from '../utils/constants'
import { optionalText, text } from './common'

const slug = z.string().trim().toLowerCase().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and single dashes')
const kobo = z.number().int().min(0).max(100_000_000_00)

export const productDetailsSchema = z.array(z.object({ label: text(40), value: text(80) })).max(12)

export const productInputSchema = z.object({
  name: text(80),
  slug,
  subtitle: optionalText(120),
  description: text(4000),
  categoryId: z.uuid(),
  status: z.enum(['draft', 'active', 'archived']),
  shape: z.enum(SHAPES).nullable(),
  details: productDetailsSchema.default([]),
  pairProductId: z.uuid().nullable().default(null),
  featured: z.boolean().default(false),
}).strict()

export const productUpdateSchema = productInputSchema.extend({
  /** Optimistic locking: the version the admin loaded. */
  version: z.number().int().min(1),
}).strict()

export const variantInputSchema = z.object({
  sku: z.string().trim().toUpperCase().min(3).max(40).regex(/^[A-Z0-9-]+$/),
  metal: z.enum(METALS.map(m => m.code) as [string, ...string[]]),
  caratLabel: z.string().trim().max(12).regex(/^\d+(\.\d{1,2})?$/).nullable(),
  size: z.enum(RING_SIZES),
  priceKobo: kobo.min(100),
  compareAtKobo: kobo.nullable().default(null),
  stockAvailable: z.number().int().min(0).max(10_000),
  isActive: z.boolean().default(true),
}).strict()

export const variantUpdateSchema = variantInputSchema.partial().extend({
  version: z.number().int().min(1),
}).strict()

export const orderStatusUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: optionalText(500),
  trackingNote: optionalText(200),
}).strict()

export const refundSchema = z.object({
  amountKobo: kobo.min(100),
  reason: text(300),
  /** Items to put back into stock (e.g. a returned ring). Empty for a goodwill refund. */
  restockItems: z.array(z.object({ orderItemId: z.uuid(), quantity: z.number().int().min(1).max(100) })).max(50).default([]),
}).strict()

export const cancelOrderSchema = z.object({ reason: text(300) }).strict()

export const discountInputSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(32).regex(/^[A-Z0-9-]+$/),
  type: z.enum(['percent', 'fixed']),
  value: z.number().int().min(1),
  minSubtotalKobo: kobo.default(0),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().default(null),
  startsAt: z.iso.datetime().nullable().default(null),
  endsAt: z.iso.datetime().nullable().default(null),
  active: z.boolean().default(true),
}).strict().refine(d => d.type !== 'percent' || d.value <= 100, { message: 'A percentage is at most 100', path: ['value'] })

export const imageMetaSchema = z.object({
  alt: text(160),
  width: z.coerce.number().int().min(1).max(8000),
  height: z.coerce.number().int().min(1).max(8000),
})

export const reviewModerationSchema = z.object({ status: z.enum(['approved', 'rejected']) }).strict()

export const adminListQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.string().max(30).optional(),
  q: z.string().trim().max(80).optional(),
})
