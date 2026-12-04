export const STORE_NAME = 'Ringler'
export const STORE_TIMEZONE = 'Africa/Lagos'
export const CONTACT = {
  email: 'hello@ringler.example',
  phone: '+234 800 000 0000',
  whatsappUrl: 'https://wa.me/2348000000000',
  city: 'Lagos, Nigeria',
} as const

export const MAX_QTY_PER_LINE = 5
export const MAX_CART_LINES = 20
export const LOW_STOCK_THRESHOLD = 3
export const RESERVATION_MINUTES = 30
export const RETURNS_DAYS = 14
export const FREE_RESIZE_DAYS = 60

export const ORDER_STATUSES = ['pending_payment', 'paid', 'fulfilled', 'shipped', 'delivered', 'cancelled', 'refunded'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** Allowed order status transitions. Anything else is rejected by the order service. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['fulfilled', 'shipped', 'cancelled', 'refunded'],
  fulfilled: ['shipped', 'cancelled', 'refunded'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  paid: 'Paid',
  fulfilled: 'Ready',
  shipped: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
}

export const METALS = [
  { code: 'yellow-gold', label: 'Yellow gold', swatch: '#d4b26a' },
  { code: 'white-gold', label: 'White gold', swatch: '#e3e3e1' },
  { code: 'rose-gold', label: 'Rose gold', swatch: '#dcae9a' },
  { code: 'platinum', label: 'Platinum', swatch: '#cfd0d2' },
] as const
export type MetalCode = (typeof METALS)[number]['code']

export const RING_SIZES = ['4.5', '5', '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10', '10.5', '11', '11.5', '12'] as const

export const SHAPES = ['round', 'oval', 'pear', 'emerald', 'cushion', 'marquise'] as const
export type Shape = (typeof SHAPES)[number]

export const ANALYTICS_EVENTS = ['view_product', 'add_to_cart', 'begin_checkout', 'purchase'] as const
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number]

export const CONSENT_COOKIE = 'rg_consent'
