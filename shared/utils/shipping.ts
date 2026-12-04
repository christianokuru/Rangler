/**
 * Lagos delivery zones. Single source of truth for the storefront, checkout and order code.
 * Changing a price here changes it everywhere after a deploy (see docs/decisions.md D-24).
 */

export const FREE_DELIVERY_THRESHOLD_KOBO = 250_000_00

export const DELIVERY_ZONES = [
  { code: 'mainland', name: 'Mainland', areas: 'Ikeja, Yaba, Surulere, Maryland, Gbagada', priceKobo: 3_000_00, eta: '1–3 business days' },
  { code: 'island', name: 'Island', areas: 'VI, Ikoyi, Lagos Island, Lekki Phase 1', priceKobo: 3_500_00, eta: '1–2 business days' },
  { code: 'lekki-ajah', name: 'Lekki – Ajah', areas: 'Chevron, Ajah, Sangotedo, Abraham Adesanya', priceKobo: 4_500_00, eta: '2–3 business days' },
  { code: 'outer', name: 'Outer Lagos', areas: 'Ikorodu, Epe, Badagry, Ojo', priceKobo: 6_000_00, eta: '2–4 business days' },
] as const

export type DeliveryZone = (typeof DELIVERY_ZONES)[number]
export type DeliveryZoneCode = DeliveryZone['code']

export const DELIVERY_ZONE_CODES = DELIVERY_ZONES.map(z => z.code) as [DeliveryZoneCode, ...DeliveryZoneCode[]]

export function findZone(code: string): DeliveryZone | undefined {
  return DELIVERY_ZONES.find(z => z.code === code)
}
