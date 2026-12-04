/**
 * Seeds categories, 14 sample rings with variants, discount codes and (locally) a test admin.
 * Safe to re-run: it only inserts what's missing (by slug / sku / code / email).
 *
 *   npm run db:seed                 # uses DATABASE_URL from .env
 *   SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... npm run db:seed
 */
import 'dotenv/config'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { hashPassword } from 'better-auth/crypto'
import * as schema from '../server/db/schema'
import { RING_SIZES } from '../shared/utils/constants'

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set')

const PEXELS = 'https://images.pexels.com/photos/'
const P = {
  a: '30541169/pexels-photo-30541169.jpeg',
  b: '30541170/pexels-photo-30541170.jpeg',
  c: '30541171/pexels-photo-30541171.jpeg',
  d: '30541177/pexels-photo-30541177.jpeg',
  e: '30541178/pexels-photo-30541178.jpeg',
  f: '30541184/pexels-photo-30541184.jpeg',
  g: '30541185/pexels-photo-30541185.jpeg',
  h: '30541186/pexels-photo-30541186.jpeg',
  i: '30541187/pexels-photo-30541187.jpeg',
  j: '30541188/pexels-photo-30541188.jpeg',
  k: '34551568/pexels-photo-34551568.jpeg',
  l: '19525067/pexels-photo-19525067.jpeg',
  m: '18451698/pexels-photo-18451698.jpeg',
  n: '32792085/pexels-photo-32792085.jpeg',
} as const
type PhotoKey = keyof typeof P

const CATEGORIES = [
  { slug: 'engagement-rings', name: 'Engagement rings', description: 'Every centre stone is a lab-grown diamond with its own IGI report, set by hand in 18k gold.' },
  { slug: 'wedding-bands', name: 'Wedding bands', description: 'Bands for the day itself, made to sit flush with your engagement ring.' },
  { slug: 'eternity-rings', name: 'Eternity rings', description: 'Diamonds all the way round, for anniversaries and the moments after.' },
  { slug: 'couple-sets', name: 'Couple sets', description: 'Matching his-and-hers bands, sold separately so each fits perfectly.' },
  { slug: 'promise-rings', name: 'Promise rings', description: 'A smaller diamond for a big promise.' },
]

interface SeedProduct {
  slug: string
  name: string
  subtitle: string
  category: string
  shape: string | null
  featured?: boolean
  description: string
  details: { label: string, value: string }[]
  /** carat label → price in naira (yellow/white/rose gold). Use `null` key for products without a centre stone. */
  prices: Record<string, number>
  metals?: ('yellow-gold' | 'white-gold' | 'rose-gold' | 'platinum')[]
  sizes: readonly string[]
  photos: PhotoKey[]
  alt: string
  pair?: string
}

const WOMEN = RING_SIZES.slice(0, 10) // 4.5 – 9
const MEN = RING_SIZES.slice(5) // 7 – 12

const PRODUCTS: SeedProduct[] = [
  { slug: 'the-adaeze', name: 'The Adaeze', subtitle: 'Oval solitaire, four claws', category: 'engagement-rings', shape: 'oval', featured: true, prices: { '1.0': 890_000, '1.5': 1_250_000, '2.0': 1_970_000 }, metals: ['yellow-gold', 'white-gold', 'rose-gold', 'platinum'], sizes: WOMEN, photos: ['e', 'b', 'c', 'i'], alt: 'An oval diamond solitaire in yellow gold on a white plinth', description: 'A single oval diamond held on four slim claws, so the stone sits high and catches light from the side. The band tapers to a fine knife edge. Made to order in Lagos in about ten working days.', details: [{ label: 'Colour', value: 'F' }, { label: 'Clarity', value: 'VS1' }, { label: 'Origin', value: 'Lab-grown (CVD)' }, { label: 'Certificate', value: 'IGI' }, { label: 'Band width', value: '1.8 mm' }] },
  { slug: 'the-ife', name: 'The Ife', subtitle: 'Round brilliant solitaire', category: 'engagement-rings', shape: 'round', featured: true, prices: { '0.75': 690_000, '1.0': 890_000, '1.5': 1_290_000 }, metals: ['yellow-gold', 'white-gold', 'rose-gold', 'platinum'], sizes: WOMEN, photos: ['b', 'e', 'k'], alt: 'A round diamond solitaire in yellow gold', description: 'The classic: a round brilliant on six claws, on a plain polished band. If you are unsure what she would choose, this is the ring most people say yes to.', details: [{ label: 'Colour', value: 'F' }, { label: 'Clarity', value: 'VS1' }, { label: 'Origin', value: 'Lab-grown (CVD)' }, { label: 'Certificate', value: 'IGI' }] },
  { slug: 'the-amara', name: 'The Amara', subtitle: 'Oval with a pavé band', category: 'engagement-rings', shape: 'oval', featured: true, prices: { '1.5': 1_650_000, '2.0': 2_150_000 }, sizes: WOMEN, photos: ['f', 'g', 'c'], alt: 'An oval diamond ring with a pavé band on an abstract background', description: 'An oval centre stone over a band set halfway round with small diamonds, for more sparkle from every angle.', details: [{ label: 'Colour', value: 'F' }, { label: 'Clarity', value: 'VS1' }, { label: 'Pavé', value: '0.25 ct total' }, { label: 'Certificate', value: 'IGI' }] },
  { slug: 'the-simi', name: 'The Simi', subtitle: 'Oval halo', category: 'engagement-rings', shape: 'oval', featured: true, prices: { '1.0': 1_180_000, '1.2': 1_380_000, '1.5': 1_620_000 }, sizes: WOMEN, photos: ['i', 'j', 'e'], alt: 'An oval halo diamond ring in yellow gold', description: 'A ring of small diamonds around the centre stone makes it look larger and brighter. A favourite for a first big moment.', details: [{ label: 'Colour', value: 'G' }, { label: 'Clarity', value: 'VS2' }, { label: 'Halo', value: '0.3 ct total' }, { label: 'Certificate', value: 'IGI' }] },
  { slug: 'the-kemi', name: 'The Kemi', subtitle: 'Toi et moi, pear and oval', category: 'engagement-rings', shape: 'pear', prices: { 1.6: 1_940_000 }, sizes: WOMEN, photos: ['j', 'h', 'd'], alt: 'A toi et moi ring with two diamonds side by side', description: 'Two stones, side by side: one for each of you. A pear and an oval set at a slight angle.', details: [{ label: 'Stones', value: 'Pear + oval' }, { label: 'Total', value: '1.6 ct' }, { label: 'Certificate', value: 'IGI' }] },
  { slug: 'the-nneka', name: 'The Nneka', subtitle: 'Three-stone, emerald cut', category: 'engagement-rings', shape: 'emerald', prices: { 1.8: 1_650_000 }, sizes: WOMEN, photos: ['g', 'f', 'a'], alt: 'A three-stone emerald cut diamond ring', description: 'Past, present and future: a step-cut emerald diamond between two smaller ones. Quiet, architectural, very elegant.', details: [{ label: 'Centre', value: '1.2 ct emerald' }, { label: 'Sides', value: '2 × 0.3 ct' }, { label: 'Certificate', value: 'IGI' }] },
  { slug: 'the-zara', name: 'The Zara', subtitle: 'Marquise solitaire', category: 'engagement-rings', shape: 'marquise', prices: { '1.0': 980_000, '1.5': 1_390_000 }, sizes: WOMEN, photos: ['c', 'n', 'k'], alt: 'A marquise diamond ring in dramatic light', description: 'A long, pointed marquise that lengthens the finger. Set north to south on a slim band.', details: [{ label: 'Colour', value: 'F' }, { label: 'Clarity', value: 'VS2' }, { label: 'Certificate', value: 'IGI' }] },
  { slug: 'the-ireti', name: 'The Ireti', subtitle: 'Full eternity, 2.4 ct total', category: 'eternity-rings', shape: 'round', prices: { 2.4: 1_480_000 }, sizes: WOMEN, photos: ['d', 'a', 'h'], alt: 'A full eternity ring set with round diamonds', description: 'Round diamonds set all the way round. Made to your exact size, so it can’t be resized later.', details: [{ label: 'Stones', value: '20 × 0.12 ct' }, { label: 'Setting', value: 'Shared claw' }] },
  { slug: 'the-ola', name: 'The Ola band', subtitle: 'Half eternity band, 0.5 ct', category: 'wedding-bands', shape: null, prices: { '': 420_000 }, metals: ['yellow-gold', 'white-gold', 'rose-gold'], sizes: WOMEN, photos: ['a', 'd'], alt: 'A half eternity wedding band in yellow gold', description: 'Diamonds across the top half, plain gold underneath for comfort. Sits flush beside any of our engagement rings.', details: [{ label: 'Stones', value: '0.5 ct total' }, { label: 'Width', value: '2 mm' }], pair: 'the-tolu' },
  { slug: 'the-tolu', name: 'The Tolu band', subtitle: 'Men’s court band, 4 mm', category: 'wedding-bands', shape: null, prices: { '': 280_000 }, metals: ['yellow-gold', 'white-gold', 'rose-gold'], sizes: MEN, photos: ['h', 'a'], alt: 'A plain polished men’s gold wedding band', description: 'A polished court-profile band, rounded inside so it is comfortable all day.', details: [{ label: 'Width', value: '4 mm' }, { label: 'Profile', value: 'Court' }], pair: 'the-ola' },
  { slug: 'the-bisi', name: 'The Bisi (hers)', subtitle: 'Twisted band with diamonds', category: 'couple-sets', shape: null, prices: { '': 360_000 }, metals: ['yellow-gold', 'white-gold', 'rose-gold'], sizes: WOMEN, photos: ['g', 'm'], alt: 'A women’s twisted gold band with small diamonds', description: 'A softly twisted band with small diamonds. Matches The Bayo.', details: [{ label: 'Stones', value: '0.15 ct total' }], pair: 'the-bayo' },
  { slug: 'the-bayo', name: 'The Bayo (his)', subtitle: 'Twisted band, brushed finish', category: 'couple-sets', shape: null, prices: { '': 310_000 }, metals: ['yellow-gold', 'white-gold', 'rose-gold'], sizes: MEN, photos: ['m', 'h'], alt: 'A men’s brushed gold twisted band', description: 'The same twist as The Bisi, in a wider, brushed band. Matches The Bisi.', details: [{ label: 'Width', value: '5 mm' }], pair: 'the-bisi' },
  { slug: 'the-lola', name: 'The Lola', subtitle: 'Promise ring, 0.1 ct', category: 'promise-rings', shape: 'round', prices: { 0.1: 145_000 }, metals: ['yellow-gold', 'rose-gold'], sizes: WOMEN, photos: ['m', 'b'], alt: 'A delicate gold promise ring with a small diamond', description: 'A fine band with a single small diamond. Easy to wear every day.', details: [{ label: 'Band', value: '1.5 mm' }] },
  { slug: 'the-dami', name: 'The Dami', subtitle: 'Promise ring, bezel set', category: 'promise-rings', shape: 'round', prices: { 0.05: 95_000 }, metals: ['yellow-gold', 'white-gold'], sizes: WOMEN, photos: ['n', 'm'], alt: 'A slim promise ring with a bezel-set diamond', description: 'A tiny diamond in a smooth gold collar, so nothing catches on clothes.', details: [{ label: 'Setting', value: 'Bezel' }] },
]

const METAL_CODES = { 'yellow-gold': 'YG', 'white-gold': 'WG', 'rose-gold': 'RG', 'platinum': 'PT' } as const

/** Deterministic pseudo-random stock so the seed is the same every run: mostly in stock, some low, a few sold out. */
function stockFor(sku: string): number {
  let h = 0
  for (const c of sku) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const r = h % 20
  if (r === 0) return 0
  if (r < 4) return r
  return 4 + (r % 5)
}

async function main() {
  const pool = new pg.Pool({ connectionString: url })
  const db = drizzle({ client: pool, schema })
  try {
    for (const [position, c] of CATEGORIES.entries()) {
      await db.insert(schema.categories).values({ ...c, position }).onConflictDoNothing({ target: schema.categories.slug })
    }
    const cats = await db.select().from(schema.categories)
    const ids = new Map<string, string>()

    for (const [index, p] of PRODUCTS.entries()) {
      const categoryId = cats.find(c => c.slug === p.category)?.id
      if (!categoryId) throw new Error(`Unknown category ${p.category}`)
      const [existing] = await db.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.slug, p.slug)).limit(1)
      let productId = existing?.id
      if (!productId) {
        const [created] = await db.insert(schema.products).values({
          slug: p.slug, name: p.name, subtitle: p.subtitle, description: p.description, categoryId, status: 'active', shape: p.shape, details: p.details, featured: Boolean(p.featured),
          // Stagger creation dates so "newest" ordering is stable.
          createdAt: new Date(Date.now() - index * 86_400_000),
        }).returning({ id: schema.products.id })
        productId = created!.id
        await db.insert(schema.productImages).values(p.photos.map((key, position) => ({ productId: productId!, src: `${PEXELS}${P[key]}`, alt: position === 0 ? p.alt : `${p.name}, view ${position + 1}`, width: 1200, height: 1500, position })))
      }
      ids.set(p.slug, productId)

      const metals = p.metals ?? ['yellow-gold', 'white-gold', 'rose-gold']
      const rows = []
      for (const [carat, naira] of Object.entries(p.prices)) {
        for (const metal of metals) {
          for (const size of p.sizes) {
            const sku = `${p.slug.replace('the-', '').toUpperCase()}-${METAL_CODES[metal]}${carat ? `-${carat.replace('.', '')}` : ''}-${size.replace('.', 'H')}`
            const price = Math.round(naira * (metal === 'platinum' ? 1.12 : 1) / 1000) * 1000
            rows.push({ productId, sku, metal, caratLabel: carat || null, size, priceKobo: price * 100, stockAvailable: stockFor(sku) })
          }
        }
      }
      await db.insert(schema.productVariants).values(rows).onConflictDoNothing({ target: schema.productVariants.sku })
      const from = Math.min(...rows.map(r => r.priceKobo))
      await db.update(schema.products).set({ fromPriceKobo: from }).where(eq(schema.products.id, productId))
    }

    for (const p of PRODUCTS) {
      if (p.pair) await db.update(schema.products).set({ pairProductId: ids.get(p.pair) ?? null }).where(eq(schema.products.slug, p.slug))
    }

    const day = 86_400_000
    const codes = [
      { code: 'WELCOME10', type: 'percent' as const, value: 10, minSubtotalKobo: 100_000_00, maxRedemptions: null, endsAt: null },
      { code: 'SAVE50K', type: 'fixed' as const, value: 50_000_00, minSubtotalKobo: 500_000_00, maxRedemptions: 100, endsAt: null },
      { code: 'ONEUSE', type: 'percent' as const, value: 5, minSubtotalKobo: 0, maxRedemptions: 1, endsAt: null },
      { code: 'EXPIRED', type: 'percent' as const, value: 20, minSubtotalKobo: 0, maxRedemptions: null, endsAt: new Date(Date.now() - day) },
    ]
    for (const c of codes) await db.insert(schema.discountCodes).values(c).onConflictDoNothing({ target: schema.discountCodes.code })

    const adminEmail = process.env.SEED_ADMIN_EMAIL
    const adminPassword = process.env.SEED_ADMIN_PASSWORD
    if (adminEmail && adminPassword) await createAdmin(db, adminEmail, adminPassword, 'Store admin')

    console.log(`Seeded ${CATEGORIES.length} categories, ${PRODUCTS.length} products, ${codes.length} discount codes${adminEmail ? ', 1 admin' : ''}.`)
  }
  finally {
    await pool.end()
  }
}

export async function createAdmin(db: ReturnType<typeof drizzle<typeof schema>>, email: string, password: string, name: string) {
  if (password.length < 12) throw new Error('Admin password must be at least 12 characters')
  const normalised = email.toLowerCase()
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, normalised)).limit(1)
  if (existing) {
    await db.update(schema.user).set({ role: 'admin' }).where(eq(schema.user.id, existing.id))
    return existing.id
  }
  const id = crypto.randomUUID()
  await db.insert(schema.user).values({ id, email: normalised, name, emailVerified: true, role: 'admin' })
  await db.insert(schema.account).values({ id: crypto.randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await hashPassword(password) })
  return id
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
