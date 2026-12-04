/**
 * The one price calculator. Used by the cart, checkout and order code on the server, and by the
 * UI only to *display* estimates. The server always recomputes before charging.
 */
import { vatPortion } from './money'
import { FREE_DELIVERY_THRESHOLD_KOBO } from './shipping'

export interface PricedLine {
  unitPriceKobo: number
  quantity: number
}

export interface DiscountRule {
  type: 'percent' | 'fixed'
  /** Percent: whole number 1–100. Fixed: kobo. */
  value: number
  minSubtotalKobo: number
}

export interface Totals {
  subtotalKobo: number
  discountKobo: number
  shippingKobo: number
  totalKobo: number
  vatKobo: number
  freeDelivery: boolean
  /** How much more (after discount) is needed for free delivery; 0 when already free. */
  toFreeDeliveryKobo: number
  discountApplied: boolean
}

export function lineTotal(line: PricedLine): number {
  return line.unitPriceKobo * line.quantity
}

export function subtotalOf(lines: PricedLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0)
}

/** Discount amount for a subtotal. Never more than the subtotal; 0 when the minimum isn't met. */
export function discountFor(subtotalKobo: number, rule: DiscountRule | null | undefined): number {
  if (!rule || subtotalKobo <= 0 || subtotalKobo < rule.minSubtotalKobo) return 0
  const raw = rule.type === 'percent'
    ? Math.floor((subtotalKobo * Math.min(Math.max(rule.value, 0), 100)) / 100)
    : Math.max(rule.value, 0)
  return Math.min(raw, subtotalKobo)
}

export function calculateTotals(input: {
  lines: PricedLine[]
  discount?: DiscountRule | null
  /** Zone price in kobo, or null when no zone is chosen yet. */
  zonePriceKobo: number | null
}): Totals {
  const subtotalKobo = subtotalOf(input.lines)
  const discountKobo = discountFor(subtotalKobo, input.discount)
  const afterDiscount = subtotalKobo - discountKobo
  const freeDelivery = afterDiscount >= FREE_DELIVERY_THRESHOLD_KOBO
  const shippingKobo = freeDelivery || input.zonePriceKobo === null || subtotalKobo === 0 ? 0 : input.zonePriceKobo
  const totalKobo = afterDiscount + shippingKobo
  return {
    subtotalKobo,
    discountKobo,
    shippingKobo,
    totalKobo,
    vatKobo: vatPortion(totalKobo),
    freeDelivery,
    toFreeDeliveryKobo: freeDelivery ? 0 : FREE_DELIVERY_THRESHOLD_KOBO - afterDiscount,
    discountApplied: discountKobo > 0,
  }
}
