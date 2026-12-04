import { and, asc, count, desc, eq, gte, inArray, isNull, lte, min, sql, type SQL } from 'drizzle-orm'
import { categories, productImages, productVariants, products, reviews } from '../db/schema'
import type { DbOrTx } from '../utils/db'
import { AppError } from '../utils/errors'
import type { CatalogueQuery } from '../../shared/schemas/store'
import { LOW_STOCK_THRESHOLD } from '../../shared/utils/constants'
import { fromBase64Url, toBase64Url } from '../utils/crypto'

export interface ProductCard {
  id: string
  slug: string
  name: string
  subtitle: string | null
  fromPriceKobo: number
  featured: boolean
  image: { src: string, alt: string } | null
  hoverImage: { src: string, alt: string } | null
}

const liveProduct = and(eq(products.status, 'active'), isNull(products.deletedAt))

function encodeCursor(values: unknown[]): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(values)))
}

function decodeCursor(cursor: string | undefined): unknown[] | null {
  if (!cursor) return null
  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(cursor)))
    return Array.isArray(parsed) ? parsed : null
  }
  catch {
    return null
  }
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, m => `\\${m}`)
}

export function searchCondition(q: string): SQL {
  const like = `%${escapeLike(q)}%`
  return sql`(${products.name} ILIKE ${like} OR ${products.subtitle} ILIKE ${like} OR word_similarity(${q}, ${products.name}) > 0.35 OR word_similarity(${q}, coalesce(${products.subtitle}, '')) > 0.45)`
}

async function attachImages(db: DbOrTx, rows: Omit<ProductCard, 'image' | 'hoverImage'>[]): Promise<ProductCard[]> {
  if (!rows.length) return []
  const images = await db.select({ productId: productImages.productId, src: productImages.src, alt: productImages.alt, position: productImages.position })
    .from(productImages)
    .where(and(inArray(productImages.productId, rows.map(r => r.id)), lte(productImages.position, 1)))
    .orderBy(asc(productImages.position))
  return rows.map((row) => {
    const own = images.filter(i => i.productId === row.id)
    const toImage = (i?: { src: string, alt: string }) => (i ? { src: i.src, alt: i.alt } : null)
    return { ...row, image: toImage(own[0]), hoverImage: toImage(own[1]) }
  })
}

const cardColumns = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  subtitle: products.subtitle,
  fromPriceKobo: products.fromPriceKobo,
  featured: products.featured,
  createdAt: products.createdAt,
}

export async function listProducts(db: DbOrTx, query: CatalogueQuery) {
  const conditions: SQL[] = [liveProduct as SQL]
  if (query.category) {
    const [category] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, query.category)).limit(1)
    if (!category) throw new AppError('NOT_FOUND', 'Category not found')
    conditions.push(eq(products.categoryId, category.id))
  }
  if (query.shape) conditions.push(eq(products.shape, query.shape))
  if (query.metal) {
    conditions.push(sql`EXISTS (SELECT 1 FROM ${productVariants} WHERE ${productVariants.productId} = ${products.id} AND ${productVariants.metal} = ${query.metal} AND ${productVariants.isActive})`)
  }
  if (query.minPrice !== undefined) conditions.push(gte(products.fromPriceKobo, query.minPrice))
  if (query.maxPrice !== undefined) conditions.push(lte(products.fromPriceKobo, query.maxPrice))
  if (query.q) conditions.push(searchCondition(query.q))

  const where = and(...conditions)
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(products).where(where)

  // Keyset pagination: each sort is a tuple compared in one direction.
  const sorts = {
    'featured': { cols: [sql`${products.featured}::int`, products.createdAt, products.id], dir: 'desc' },
    'newest': { cols: [products.createdAt, products.id], dir: 'desc' },
    'price-asc': { cols: [products.fromPriceKobo, products.id], dir: 'asc' },
    'price-desc': { cols: [products.fromPriceKobo, products.id], dir: 'desc' },
  } as const
  const sort = sorts[query.sort]
  const cursor = decodeCursor(query.cursor)
  const pageConditions = [where as SQL]
  if (cursor && cursor.length === sort.cols.length) {
    const op = sort.dir === 'desc' ? sql`<` : sql`>`
    const values = cursor.map((v, i) => (sort.cols[i] === products.createdAt ? new Date(String(v)) : v))
    pageConditions.push(sql`(${sql.join(sort.cols.map(c => sql`${c}`), sql`, `)}) ${op} (${sql.join(values.map(v => sql`${v}`), sql`, `)})`)
  }
  const orderBy = sort.cols.map(c => (sort.dir === 'desc' ? desc(c) : asc(c)))
  const rows = await db.select(cardColumns).from(products).where(and(...pageConditions)).orderBy(...orderBy).limit(query.limit + 1)

  const page = rows.slice(0, query.limit)
  const last = page[page.length - 1]
  let nextCursor: string | null = null
  if (rows.length > query.limit && last) {
    const key = {
      'featured': [last.featured ? 1 : 0, last.createdAt.toISOString(), last.id],
      'newest': [last.createdAt.toISOString(), last.id],
      'price-asc': [last.fromPriceKobo, last.id],
      'price-desc': [last.fromPriceKobo, last.id],
    }[query.sort]
    nextCursor = encodeCursor(key)
  }
  const items = await attachImages(db, page.map(({ createdAt: _createdAt, ...rest }) => rest))
  return { items, nextCursor, total }
}

export async function searchProducts(db: DbOrTx, q: string, limit: number) {
  const rows = await db.select(cardColumns).from(products)
    .where(and(liveProduct, searchCondition(q)))
    .orderBy(desc(sql`greatest(word_similarity(${q}, ${products.name}), word_similarity(${q}, coalesce(${products.subtitle}, '')))`))
    .limit(limit)
  return attachImages(db, rows.map(({ createdAt: _createdAt, ...rest }) => rest))
}

export async function listCategories(db: DbOrTx) {
  return db.select({ id: categories.id, slug: categories.slug, name: categories.name, description: categories.description })
    .from(categories).orderBy(asc(categories.position))
}

export async function getCategory(db: DbOrTx, slug: string) {
  const [category] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1)
  if (!category) throw new AppError('NOT_FOUND', 'Category not found')
  return category
}

export async function listFeatured(db: DbOrTx, limit = 4) {
  const rows = await db.select(cardColumns).from(products).where(liveProduct).orderBy(desc(products.featured), desc(products.createdAt)).limit(limit)
  return attachImages(db, rows.map(({ createdAt: _createdAt, ...rest }) => rest))
}

export type StockState = 'in_stock' | 'low_stock' | 'out_of_stock'

export function stockState(available: number): StockState {
  if (available <= 0) return 'out_of_stock'
  return available <= LOW_STOCK_THRESHOLD ? 'low_stock' : 'in_stock'
}

export async function getProduct(db: DbOrTx, slug: string) {
  const [product] = await db.select({
    id: products.id,
    slug: products.slug,
    name: products.name,
    subtitle: products.subtitle,
    description: products.description,
    shape: products.shape,
    details: products.details,
    pairProductId: products.pairProductId,
    fromPriceKobo: products.fromPriceKobo,
    category: { slug: categories.slug, name: categories.name },
  }).from(products).innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.slug, slug), liveProduct)).limit(1)
  if (!product) throw new AppError('NOT_FOUND', 'This ring is no longer available')

  const [variantRows, images, ratingRows, pair] = await Promise.all([
    db.select({
      id: productVariants.id,
      sku: productVariants.sku,
      metal: productVariants.metal,
      caratLabel: productVariants.caratLabel,
      size: productVariants.size,
      priceKobo: productVariants.priceKobo,
      compareAtKobo: productVariants.compareAtKobo,
      stockAvailable: productVariants.stockAvailable,
    }).from(productVariants).where(and(eq(productVariants.productId, product.id), eq(productVariants.isActive, true))),
    db.select({ id: productImages.id, src: productImages.src, alt: productImages.alt, width: productImages.width, height: productImages.height })
      .from(productImages).where(eq(productImages.productId, product.id)).orderBy(asc(productImages.position)),
    db.select({ count: count(), avg: sql<string | null>`avg(${reviews.rating})` }).from(reviews)
      .where(and(eq(reviews.productId, product.id), eq(reviews.status, 'approved'))),
    product.pairProductId ? getPairCard(db, product.pairProductId) : Promise.resolve(null),
  ])

  // Only expose a stock *state* and the exact count when it's low (the "Only N left" message must be true).
  const variants = variantRows.map(({ stockAvailable, ...v }) => ({
    ...v,
    stock: stockState(stockAvailable),
    lowStockCount: stockState(stockAvailable) === 'low_stock' ? stockAvailable : null,
  }))
  const rating = ratingRows[0]
  return {
    ...product,
    variants,
    images,
    pair,
    rating: { count: rating?.count ?? 0, average: rating?.avg ? Number(Number(rating.avg).toFixed(1)) : null },
  }
}

async function getPairCard(db: DbOrTx, id: string): Promise<ProductCard | null> {
  const rows = await db.select(cardColumns).from(products).where(and(eq(products.id, id), liveProduct)).limit(1)
  const [card] = await attachImages(db, rows.map(({ createdAt: _createdAt, ...rest }) => rest))
  return card ?? null
}

export async function relatedProducts(db: DbOrTx, productId: string, limit = 4) {
  const [source] = await db.select({ categoryId: products.categoryId }).from(products).where(eq(products.id, productId)).limit(1)
  if (!source) return []
  const rows = await db.select(cardColumns).from(products)
    .where(and(liveProduct, eq(products.categoryId, source.categoryId), sql`${products.id} <> ${productId}`))
    .orderBy(desc(products.featured), desc(products.createdAt)).limit(limit)
  return attachImages(db, rows.map(({ createdAt: _createdAt, ...rest }) => rest))
}

export async function listApprovedReviews(db: DbOrTx, productId: string, limit = 10) {
  return db.select({ id: reviews.id, authorName: reviews.authorName, rating: reviews.rating, title: reviews.title, body: reviews.body, createdAt: reviews.createdAt })
    .from(reviews).where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved')))
    .orderBy(desc(reviews.createdAt)).limit(limit)
}

/** Keeps `products.from_price_kobo` equal to the cheapest active variant (used for sorting and price filters). */
export async function refreshFromPrice(db: DbOrTx, productId: string) {
  const [row] = await db.select({ value: min(productVariants.priceKobo) }).from(productVariants)
    .where(and(eq(productVariants.productId, productId), eq(productVariants.isActive, true)))
  await db.update(products).set({ fromPriceKobo: row?.value ?? 0 }).where(eq(products.id, productId))
}

export async function sitemapEntries(db: DbOrTx) {
  const [productRows, categoryRows] = await Promise.all([
    db.select({ slug: products.slug, updatedAt: products.updatedAt }).from(products).where(liveProduct),
    db.select({ slug: categories.slug }).from(categories),
  ])
  return { products: productRows, categories: categoryRows }
}
