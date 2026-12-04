import { describe, expect, it } from 'vitest'
import { calculateTotals, discountFor } from '#shared/utils/pricing'
import { formatNaira, vatPortion } from '#shared/utils/money'
import { FREE_DELIVERY_THRESHOLD_KOBO } from '#shared/utils/shipping'

describe('money', () => {
  it('formats naira without kobo when whole, with kobo otherwise', () => {
    expect(formatNaira(1_250_000_00)).toBe('₦1,250,000')
    expect(formatNaira(150)).toBe('₦1.50')
    expect(formatNaira(0)).toBe('₦0')
  })
  it('extracts the VAT portion from an inclusive price', () => {
    expect(vatPortion(10_750)).toBe(750)
    expect(vatPortion(0)).toBe(0)
  })
})

describe('calculateTotals', () => {
  const ring = { unitPriceKobo: 100_000_00, quantity: 1 }

  it('adds zone delivery under the free threshold', () => {
    const t = calculateTotals({ lines: [ring], zonePriceKobo: 3_000_00 })
    expect(t).toMatchObject({ subtotalKobo: 100_000_00, shippingKobo: 3_000_00, totalKobo: 103_000_00, freeDelivery: false })
    expect(t.toFreeDeliveryKobo).toBe(FREE_DELIVERY_THRESHOLD_KOBO - 100_000_00)
  })

  it('gives free delivery at the threshold, judged after the discount', () => {
    const lines = [{ unitPriceKobo: FREE_DELIVERY_THRESHOLD_KOBO, quantity: 1 }]
    expect(calculateTotals({ lines, zonePriceKobo: 6_000_00 }).shippingKobo).toBe(0)
    const discounted = calculateTotals({ lines, zonePriceKobo: 6_000_00, discount: { type: 'fixed', value: 1_00, minSubtotalKobo: 0 } })
    expect(discounted.freeDelivery).toBe(false)
    expect(discounted.shippingKobo).toBe(6_000_00)
  })

  it('caps a discount at the subtotal (never negative)', () => {
    expect(discountFor(50_00, { type: 'fixed', value: 1_000_000_00, minSubtotalKobo: 0 })).toBe(50_00)
    const t = calculateTotals({ lines: [{ unitPriceKobo: 50_00, quantity: 1 }], zonePriceKobo: 3_000_00, discount: { type: 'fixed', value: 1_000_000_00, minSubtotalKobo: 0 } })
    expect(t.totalKobo).toBe(3_000_00)
  })

  it('rounds percentage discounts down to whole kobo and ignores codes below their minimum', () => {
    expect(discountFor(333, { type: 'percent', value: 10, minSubtotalKobo: 0 })).toBe(33)
    expect(discountFor(99_00, { type: 'percent', value: 10, minSubtotalKobo: 100_00 })).toBe(0)
    expect(discountFor(100_00, { type: 'percent', value: 150, minSubtotalKobo: 0 })).toBe(100_00)
  })

  it('charges no delivery on an empty cart or before a zone is chosen', () => {
    expect(calculateTotals({ lines: [], zonePriceKobo: 3_000_00 }).totalKobo).toBe(0)
    expect(calculateTotals({ lines: [ring], zonePriceKobo: null }).shippingKobo).toBe(0)
  })
})
