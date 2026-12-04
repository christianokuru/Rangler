import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm'
import { cartItems, carts, productImages, productVariants, products } from '../db/schema'
import type { DbOrTx } from '../utils/db'
import { AppError } from '../utils/errors'
import { calculateTotals, type Totals } from '../../shared/utils/pricing'
import { MAX_CART_LINES, MAX_QTY_PER_LINE, METALS } from '../../shared/utils/constants'
import { findZone } from '../../shared/utils/shipping'
import { checkDiscount, findDiscount } from './discounts'

export type LineIssue = 'unavailable' | 'out_of_stock' | 'insufficient_stock' | 'price_changed' | null

export interface CartLine {
  id: string
  variantId: string
  productId: string
  productSlug: string
  productName: string
  variantLabel: string
  sku: string
  imageSrc: string | null
  quantity: number
  unitPriceKobo: number
  priceSeenKobo: number
  available: number
  issue: LineIssue
}

export interface CartView {
  id: string | null
  lines: CartLine[]
  count: number
  totals: Totals
  discount: { code: string, valid: boolean, message: string | null } | null
  /** True when anything must be fixed before checkout (stock or availability). */
  blocked: boolean
}

export function variantLabel(v: { metal: string, caratLabel: string | null, size: string }): string {
  const metal = METALS.find(m => m.code === v.metal)?.label ?? v.metal
  return [v.caratLabel ? `${v.caratLabel} ct` : null, `18k ${metal.toLowerCase()}`.replace('18k platinum', 'Platinum'), `Size ${v.size}`].filter(Boolean).join(' · ')
}

export function emptyCartView(): CartView {
  return { id: null, lines: [], count: 0, totals: calculateTotals({ lines: [], zonePriceKobo: null }), discount: null, blocked: false }
}

export async function findUserCart(db: DbOrTx, userId: string) {
  const [cart] = await db.select({ id: carts.id }).from(carts).where(eq(carts.userId, userId)).limit(1)
  return cart?.id ?? null
}

export async function cartExists(db: DbOrTx, cartId: string): Promise<boolean> {
  const [cart] = await db.select({ id: carts.id, userId: carts.userId }).from(carts).where(eq(carts.id, cartId)).limit(1)
  // A guest cookie must never reach a cart that now belongs to a signed-in user.
  return Boolean(cart && !cart.userId)
}

export async function createCart(db: DbOrTx, userId: string | null): Promise<string> {
  if (userId) {
    const [row] = await db.insert(carts).values({ userId }).onConflictDoUpdate({ target: carts.userId, set: { updatedAt: new Date() } }).returning({ id: carts.id })
    return row!.id
  }
  const [row] = await db.insert(carts).values({}).returning({ id: carts.id })
  return row!.id
}

export async function getCartView(db: DbOrTx, cartId: string | null, zoneCode?: string | null): Promise<CartView> {
  if (!cartId) return emptyCartView()
  const [cart] = await db.select({ id: carts.id, discountCode: carts.discountCode }).from(carts).where(eq(carts.id, cartId)).limit(1)
  if (!cart) return emptyCartView()

  const rows = await db.select({
    id: cartItems.id,
    variantId: cartItems.variantId,
    quantity: cartItems.quantity,
    priceSeenKobo: cartItems.priceSeenKobo,
    productId: products.id,
    productSlug: products.slug,
    productName: products.name,
    productLive: sql<boolean>`${products.status} = 'active' AND ${products.deletedAt} IS NULL`,
    variantActive: productVariants.isActive,
    sku: productVariants.sku,
    metal: productVariants.metal,
    caratLabel: productVariants.caratLabel,
    size: productVariants.size,
    priceKobo: productVariants.priceKobo,
    stockAvailable: productVariants.stockAvailable,
  }).from(cartItems)
    .innerJoin(productVariants, eq(productVariants.id, cartItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(cartItems.cartId, cartId))
    .orderBy(asc(cartItems.createdAt))

  const images = rows.length
    ? await db.select({ productId: productImages.productId, src: productImages.src }).from(productImages)
        .where(and(inArray(productImages.productId, rows.map(r => r.productId)), lte(productImages.position, 0)))
    : []

  const lines: CartLine[] = rows.map((r) => {
    let issue: LineIssue = null
    if (!r.productLive || !r.variantActive) issue = 'unavailable'
    else if (r.stockAvailable <= 0) issue = 'out_of_stock'
    else if (r.stockAvailable < r.quantity) issue = 'insufficient_stock'
    else if (r.priceKobo !== r.priceSeenKobo) issue = 'price_changed'
    return {
      id: r.id,
      variantId: r.variantId,
      productId: r.productId,
      productSlug: r.productSlug,
      productName: r.productName,
      variantLabel: variantLabel(r),
      sku: r.sku,
      imageSrc: images.find(i => i.productId === r.productId)?.src ?? null,
      quantity: r.quantity,
      unitPriceKobo: r.priceKobo,
      priceSeenKobo: r.priceSeenKobo,
      available: Math.max(r.stockAvailable, 0),
      issue,
    }
  })

  const purchasable = lines.filter(l => l.issue === null || l.issue === 'price_changed')
  const subtotal = purchasable.reduce((s, l) => s + l.unitPriceKobo * l.quantity, 0)
  let discountInfo: CartView['discount'] = null
  let rule = null
  if (cart.discountCode) {
    const check = checkDiscount(await findDiscount(db, cart.discountCode), subtotal)
    discountInfo = { code: cart.discountCode, valid: check.ok, message: check.ok ? null : check.reason }
    if (check.ok) rule = check.rule
  }
  const zone = zoneCode ? findZone(zoneCode) : undefined
  const totals = calculateTotals({ lines: purchasable, discount: rule, zonePriceKobo: zone?.priceKobo ?? null })
  return {
    id: cart.id,
    lines,
    count: lines.reduce((s, l) => s + l.quantity, 0),
    totals,
    discount: discountInfo,
    blocked: lines.some(l => l.issue !== null && l.issue !== 'price_changed'),
  }
}

async function loadSellableVariant(db: DbOrTx, variantId: string) {
  const [variant] = await db.select({
    id: productVariants.id,
    priceKobo: productVariants.priceKobo,
    stockAvailable: productVariants.stockAvailable,
    live: sql<boolean>`${productVariants.isActive} AND ${products.status} = 'active' AND ${products.deletedAt} IS NULL`,
  }).from(productVariants).innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.id, variantId)).limit(1)
  if (!variant || !variant.live) throw new AppError('NOT_FOUND', 'This ring is no longer available')
  return variant
}

export async function addItem(db: DbOrTx, cartId: string, variantId: string, quantity: number) {
  const variant = await loadSellableVariant(db, variantId)
  const [existing] = await db.select({ quantity: cartItems.quantity }).from(cartItems)
    .where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId))).limit(1)
  if (!existing) {
    const [{ lines } = { lines: 0 }] = await db.select({ lines: sql<number>`count(*)::int` }).from(cartItems).where(eq(cartItems.cartId, cartId))
    if (lines >= MAX_CART_LINES) throw new AppError('CONFLICT', `Your bag can hold up to ${MAX_CART_LINES} different rings`)
  }
  const wanted = (existing?.quantity ?? 0) + quantity
  if (wanted > MAX_QTY_PER_LINE) throw new AppError('CONFLICT', `You can buy up to ${MAX_QTY_PER_LINE} of each ring`)
  if (variant.stockAvailable <= 0) throw new AppError('OUT_OF_STOCK', 'This size is sold out', { available: 0 })
  if (wanted > variant.stockAvailable) throw new AppError('OUT_OF_STOCK', `Only ${variant.stockAvailable} left in this size`, { available: variant.stockAvailable })

  await db.insert(cartItems).values({ cartId, variantId, quantity: wanted, priceSeenKobo: variant.priceKobo })
    .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.variantId], set: { quantity: wanted, priceSeenKobo: variant.priceKobo } })
  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId))
}

/** Quantity 0 removes the line. The cart id is always part of the WHERE, so one cart can't touch another's lines. */
export async function updateItem(db: DbOrTx, cartId: string, itemId: string, quantity: number) {
  const [item] = await db.select({ variantId: cartItems.variantId }).from(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId))).limit(1)
  if (!item) throw new AppError('NOT_FOUND', 'That item is no longer in your bag')
  if (quantity === 0) {
    await db.delete(cartItems).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)))
  }
  else {
    const variant = await loadSellableVariant(db, item.variantId)
    if (quantity > variant.stockAvailable) throw new AppError('OUT_OF_STOCK', `Only ${variant.stockAvailable} left in this size`, { available: variant.stockAvailable })
    await db.update(cartItems).set({ quantity, priceSeenKobo: variant.priceKobo }).where(and(eq(cartItems.id, itemId), eq(cartItems.cartId, cartId)))
  }
  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId))
}

/** "I've seen the new prices": marks current prices as seen. */
export async function acknowledgePrices(db: DbOrTx, cartId: string) {
  await db.execute(sql`UPDATE ${cartItems} SET price_seen_kobo = v.price_kobo FROM ${productVariants} v WHERE ${cartItems.variantId} = v.id AND ${cartItems.cartId} = ${cartId}`)
}

export async function setDiscountCode(db: DbOrTx, cartId: string, code: string | null) {
  if (code) {
    const view = await getCartView(db, cartId)
    const subtotal = view.totals.subtotalKobo
    const check = checkDiscount(await findDiscount(db, code), subtotal)
    if (!check.ok) throw new AppError('DISCOUNT_INVALID', check.reason)
  }
  await db.update(carts).set({ discountCode: code, updatedAt: new Date() }).where(eq(carts.id, cartId))
}

/** Sign-in: fold the guest cart into the user's cart, keeping within stock and per-line limits. */
export async function mergeGuestCart(db: DbOrTx, guestCartId: string, userId: string): Promise<string> {
  const userCartId = await createCart(db, userId)
  if (guestCartId === userCartId) return userCartId
  const guestLines = await db.select({ variantId: cartItems.variantId, quantity: cartItems.quantity, priceSeenKobo: cartItems.priceSeenKobo })
    .from(cartItems).where(eq(cartItems.cartId, guestCartId))
  for (const line of guestLines) {
    const [variant] = await db.select({ stock: productVariants.stockAvailable }).from(productVariants).where(eq(productVariants.id, line.variantId)).limit(1)
    const [existing] = await db.select({ quantity: cartItems.quantity }).from(cartItems).where(and(eq(cartItems.cartId, userCartId), eq(cartItems.variantId, line.variantId))).limit(1)
    const combined = Math.min((existing?.quantity ?? 0) + line.quantity, MAX_QTY_PER_LINE, Math.max(variant?.stock ?? 0, 1))
    await db.insert(cartItems).values({ cartId: userCartId, variantId: line.variantId, quantity: combined, priceSeenKobo: line.priceSeenKobo })
      .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.variantId], set: { quantity: combined } })
  }
  const [guest] = await db.select({ discountCode: carts.discountCode }).from(carts).where(eq(carts.id, guestCartId)).limit(1)
  if (guest?.discountCode) await db.update(carts).set({ discountCode: guest.discountCode }).where(eq(carts.id, userCartId))
  await db.delete(carts).where(and(eq(carts.id, guestCartId), sql`${carts.userId} IS NULL`))
  return userCartId
}

export async function clearPurchasedLines(db: DbOrTx, cartId: string, variantIds: string[]) {
  if (!variantIds.length) return
  await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), inArray(cartItems.variantId, variantIds)))
  await db.update(carts).set({ discountCode: null }).where(eq(carts.id, cartId))
}
