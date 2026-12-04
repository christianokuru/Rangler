import { describe, expect, it } from 'vitest'
import { addToCartSchema, checkoutSchema, updateCartItemSchema } from '#shared/schemas/store'
import { cleanText, phoneSchema } from '#shared/schemas/common'
import { productUpdateSchema } from '#shared/schemas/admin'

const validCheckout = {
  email: ' Ada@Example.COM ',
  address: { fullName: 'Adaeze Ọkafọ́r 💍', phone: '0803 123 4567', line1: '14 Bourdillon Road', area: 'Ikoyi', zone: 'island' },
  acceptTerms: true,
  expectedTotalKobo: 100,
  idempotencyKey: crypto.randomUUID(),
}

describe('phone numbers', () => {
  it.each(['0803 123 4567', '+234 803 123 4567', '234-803-123-4567', '(0809)1234567'])('normalises %s', (raw) => {
    expect(phoneSchema.parse(raw)).toMatch(/^\+234[789][01]\d{8}$/)
  })
  it.each(['12345', '0603 123 4567', '+44 7700 900000', '080312345678', ''])('rejects %s', (raw) => {
    expect(phoneSchema.safeParse(raw).success).toBe(false)
  })
})

describe('text cleaning', () => {
  it('keeps any script and emoji but strips control and bidi characters', () => {
    expect(cleanText('  Ọlá  💍\u0000‮text ')).toBe('Ọlá 💍 text')
  })
})

describe('checkout schema', () => {
  it('accepts non-Latin names and normalises email', () => {
    const parsed = checkoutSchema.parse(validCheckout)
    expect(parsed.email).toBe('ada@example.com')
    expect(parsed.marketingOptIn).toBe(false)
  })
  it('rejects extra fields such as a client-supplied price or status (mass assignment)', () => {
    expect(checkoutSchema.safeParse({ ...validCheckout, totalKobo: 1 }).success).toBe(false)
    expect(checkoutSchema.safeParse({ ...validCheckout, status: 'paid' }).success).toBe(false)
  })
  it('rejects very long names and HTML is kept as plain text', () => {
    expect(checkoutSchema.safeParse({ ...validCheckout, address: { ...validCheckout.address, fullName: 'a'.repeat(121) } }).success).toBe(false)
    const parsed = checkoutSchema.parse({ ...validCheckout, address: { ...validCheckout.address, fullName: '<script>alert(1)</script>' } })
    expect(parsed.address.fullName).toBe('<script>alert(1)</script>') // stored as text; rendering escapes it
  })
  it('requires a delivery zone from the list', () => {
    expect(checkoutSchema.safeParse({ ...validCheckout, address: { ...validCheckout.address, zone: 'abuja' } }).success).toBe(false)
  })
})

describe('cart quantities', () => {
  it.each([0, -1, 1.5, 6, Number.NaN])('rejects adding %s', (quantity) => {
    expect(addToCartSchema.safeParse({ variantId: crypto.randomUUID(), quantity }).success).toBe(false)
  })
  it('allows 0 on update (removes the line) but not negatives or decimals', () => {
    expect(updateCartItemSchema.safeParse({ quantity: 0 }).success).toBe(true)
    expect(updateCartItemSchema.safeParse({ quantity: -2 }).success).toBe(false)
    expect(updateCartItemSchema.safeParse({ quantity: 2.5 }).success).toBe(false)
  })
})

describe('admin schemas', () => {
  it('requires a version for optimistic locking and refuses unknown fields', () => {
    const base = { name: 'X', slug: 'x-ring', description: 'd', categoryId: crypto.randomUUID(), status: 'draft', shape: null }
    expect(productUpdateSchema.safeParse(base).success).toBe(false)
    expect(productUpdateSchema.safeParse({ ...base, version: 1 }).success).toBe(true)
    expect(productUpdateSchema.safeParse({ ...base, version: 1, deletedAt: null }).success).toBe(false)
  })
})
