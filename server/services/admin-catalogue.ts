import { and, asc, desc, eq, ilike, isNull, lt, or, sql } from 'drizzle-orm'
import type { z } from 'zod'
import { categories, orderItems, productImages, productVariants, products } from '../db/schema'
import type { Db, DbOrTx } from '../utils/db'
import { AppError } from '../utils/errors'
import type { productInputSchema, productUpdateSchema, variantInputSchema, variantUpdateSchema } from '../../shared/schemas/admin'
import { audit, diff, type Actor } from './audit'
import { refreshFromPrice } from './catalogue'

type ProductInput = z.infer<typeof productInputSchema>
type ProductUpdate = z.infer<typeof productUpdateSchema>
type VariantInput = z.infer<typeof variantInputSchema>
type VariantUpdate = z.infer<typeof variantUpdateSchema>

export async function adminListProducts(db: DbOrTx, query: { cursor?: string, limit: number, q?: string, status?: string }) {
  const rows = await db.select({
    id: products.id,
    name: products.name,
    slug: products.slug,
    status: products.status,
    fromPriceKobo: products.fromPriceKobo,
    updatedAt: products.updatedAt,
    category: categories.name,
    stock: sql<number>`coalesce((SELECT sum(${productVariants.stockAvailable}) FROM ${productVariants} WHERE ${productVariants.productId} = ${products.id} AND ${productVariants.isActive}), 0)::int`,
    image: sql<string | null>`(SELECT ${productImages.src} FROM ${productImages} WHERE ${productImages.productId} = ${products.id} ORDER BY ${productImages.position} LIMIT 1)`,
  }).from(products).innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(
      isNull(products.deletedAt),
      query.q ? or(ilike(products.name, `%${query.q.replace(/[\\%_]/g, '\\$&')}%`), ilike(products.slug, `%${query.q.replace(/[\\%_]/g, '\\$&')}%`)) : undefined,
      query.status && ['draft', 'active', 'archived'].includes(query.status) ? eq(products.status, query.status as 'draft') : undefined,
      query.cursor ? lt(products.updatedAt, new Date(query.cursor)) : undefined,
    ))
    .orderBy(desc(products.updatedAt)).limit(query.limit + 1)
  const page = rows.slice(0, query.limit)
  return { items: page, nextCursor: rows.length > query.limit ? page[page.length - 1]?.updatedAt.toISOString() ?? null : null }
}

export async function adminGetProduct(db: DbOrTx, id: string) {
  const [product] = await db.select().from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1)
  if (!product) throw new AppError('NOT_FOUND', 'Product not found')
  const [variants, images] = await Promise.all([
    db.select().from(productVariants).where(eq(productVariants.productId, id)).orderBy(asc(productVariants.metal), asc(productVariants.caratLabel), asc(productVariants.size)),
    db.select().from(productImages).where(eq(productImages.productId, id)).orderBy(asc(productImages.position)),
  ])
  return { ...product, variants, images }
}

async function assertSlugFree(db: DbOrTx, slug: string, exceptId?: string) {
  const [clash] = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).limit(1)
  if (clash && clash.id !== exceptId) throw new AppError('CONFLICT', 'Another product already uses this URL slug', { fields: { slug: 'Already in use' } })
}

export async function createProduct(db: Db, actor: Actor, input: ProductInput) {
  await assertSlugFree(db, input.slug)
  return db.transaction(async (tx) => {
    const [created] = await tx.insert(products).values({ ...input, subtitle: input.subtitle ?? null }).returning()
    if (!created) throw new Error('insert failed')
    await audit(tx, actor, 'product.create', 'product', created.id, { name: input.name, status: input.status })
    return created
  })
}

/** Optimistic locking: the update only applies if nobody saved a newer version in the meantime. */
export async function updateProduct(db: Db, actor: Actor, id: string, input: ProductUpdate) {
  await assertSlugFree(db, input.slug, id)
  const { version, ...fields } = input
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1)
    if (!before) throw new AppError('NOT_FOUND', 'Product not found')
    const values = { ...fields, subtitle: fields.subtitle ?? null }
    const [updated] = await tx.update(products).set({ ...values, version: sql`${products.version} + 1`, updatedAt: new Date() })
      .where(and(eq(products.id, id), eq(products.version, version))).returning()
    if (!updated) throw new AppError('CONFLICT', 'Someone else saved this product while you were editing. Reload to see their changes.')
    await audit(tx, actor, 'product.update', 'product', id, diff(before as Record<string, unknown>, values))
    return updated
  })
}

/** Products with orders are soft-deleted (archived + hidden) so order history never breaks. */
export async function deleteProduct(db: Db, actor: Actor, id: string) {
  return db.transaction(async (tx) => {
    const [product] = await tx.select({ id: products.id, name: products.name }).from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1)
    if (!product) throw new AppError('NOT_FOUND', 'Product not found')
    await tx.update(products).set({ deletedAt: new Date(), status: 'archived', slug: sql`${products.slug} || '-deleted-' || substr(${products.id}::text, 1, 8)`, updatedAt: new Date() }).where(eq(products.id, id))
    await tx.update(productVariants).set({ isActive: false }).where(eq(productVariants.productId, id))
    await audit(tx, actor, 'product.delete', 'product', id, { name: product.name })
  })
}

export async function createVariant(db: Db, actor: Actor, productId: string, input: VariantInput) {
  return db.transaction(async (tx) => {
    const [product] = await tx.select({ id: products.id }).from(products).where(and(eq(products.id, productId), isNull(products.deletedAt))).limit(1)
    if (!product) throw new AppError('NOT_FOUND', 'Product not found')
    const [clash] = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.sku, input.sku)).limit(1)
    if (clash) throw new AppError('CONFLICT', 'That SKU is already used', { fields: { sku: 'Already in use' } })
    const [created] = await tx.insert(productVariants).values({ ...input, productId }).returning()
    await refreshFromPrice(tx, productId)
    await audit(tx, actor, 'variant.create', 'variant', created?.id ?? null, { sku: input.sku, priceKobo: input.priceKobo, stock: input.stockAvailable })
    return created
  })
}

export async function updateVariant(db: Db, actor: Actor, productId: string, variantId: string, input: VariantUpdate) {
  const { version, ...fields } = input
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(productVariants).where(and(eq(productVariants.id, variantId), eq(productVariants.productId, productId))).limit(1)
    if (!before) throw new AppError('NOT_FOUND', 'Variant not found')
    if (fields.sku && fields.sku !== before.sku) {
      const [clash] = await tx.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.sku, fields.sku)).limit(1)
      if (clash) throw new AppError('CONFLICT', 'That SKU is already used', { fields: { sku: 'Already in use' } })
    }
    const [updated] = await tx.update(productVariants).set({ ...fields, version: sql`${productVariants.version} + 1`, updatedAt: new Date() })
      .where(and(eq(productVariants.id, variantId), eq(productVariants.version, version))).returning()
    if (!updated) throw new AppError('CONFLICT', 'This variant changed since you loaded it (perhaps an order reserved stock). Reload and try again.')
    await refreshFromPrice(tx, productId)
    await tx.update(products).set({ updatedAt: new Date() }).where(eq(products.id, productId))
    await audit(tx, actor, 'variant.update', 'variant', variantId, diff(before as Record<string, unknown>, fields))
    return updated
  })
}

export async function addImage(db: Db, actor: Actor, productId: string, image: { src: string, alt: string, width: number, height: number }) {
  return db.transaction(async (tx) => {
    const [{ next } = { next: 0 }] = await tx.select({ next: sql<number>`coalesce(max(${productImages.position}) + 1, 0)::int` }).from(productImages).where(eq(productImages.productId, productId))
    const [created] = await tx.insert(productImages).values({ productId, ...image, position: next }).returning()
    await audit(tx, actor, 'image.add', 'product', productId, { src: image.src })
    return created
  })
}

export async function removeImage(db: Db, actor: Actor, productId: string, imageId: string) {
  return db.transaction(async (tx) => {
    const [removed] = await tx.delete(productImages).where(and(eq(productImages.id, imageId), eq(productImages.productId, productId))).returning()
    if (!removed) throw new AppError('NOT_FOUND', 'Image not found')
    await audit(tx, actor, 'image.remove', 'product', productId, { src: removed.src })
    return removed
  })
}

export async function productHasOrders(db: DbOrTx, productId: string): Promise<boolean> {
  const [row] = await db.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.productId, productId)).limit(1)
  return Boolean(row)
}

export async function listAllCategories(db: DbOrTx) {
  return db.select({ id: categories.id, name: categories.name, slug: categories.slug }).from(categories).orderBy(asc(categories.position))
}

export async function listProductOptions(db: DbOrTx) {
  return db.select({ id: products.id, name: products.name }).from(products).where(isNull(products.deletedAt)).orderBy(asc(products.name)).limit(500)
}
