import { uuidSchema } from '#shared/schemas/common'
import { imageMetaSchema } from '#shared/schemas/admin'
import { R2_WIDTHS } from '#shared/utils/images'
import { addImage } from '../../../../../services/admin-catalogue'
import type { R2BucketBinding } from '../../../../../types/cloudflare'

const MAX_BYTES = 3 * 1024 * 1024

/** WebP magic bytes: "RIFF" .... "WEBP". The browser converts uploads to WebP; we only accept real WebP. */
function isWebp(bytes: Uint8Array): boolean {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end))
  return bytes.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP'
}

/**
 * Admin image upload: three WebP widths made in the browser. Checks real file type from the bytes,
 * caps size, and stores under a random key (never the uploaded filename).
 */
export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const productId = paramValid(event, 'id', uuidSchema)
  const contentLength = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (contentLength > MAX_BYTES * 3 + 10_000) throw new AppError('VALIDATION', 'Images are too large (max 3 MB each)')
  const form = await readMultipartFormData(event)
  if (!form) throw new AppError('VALIDATION', 'No files received')
  const field = (name: string) => form.find(p => p.name === name && !p.filename)?.data.toString('utf8')
  const meta = imageMetaSchema.safeParse({ alt: field('alt'), width: field('width'), height: field('height') })
  if (!meta.success) throw new AppError('VALIDATION', 'Add a description (alt text) for the image')

  const files = R2_WIDTHS.map(w => ({ w, part: form.find(p => p.name === `w${w}`) }))
  for (const { w, part } of files) {
    if (!part?.data?.length) throw new AppError('VALIDATION', `Missing the ${w}px version`)
    if (part.data.length > MAX_BYTES) throw new AppError('VALIDATION', 'Each image must be under 3 MB')
    if (!isWebp(new Uint8Array(part.data))) throw new AppError('VALIDATION', 'Only JPEG, PNG or WebP photos can be uploaded')
  }

  const bucket = cloudflareEnv(event).R2 as R2BucketBinding | undefined
  if (!bucket) throw new AppError('SERVICE_UNAVAILABLE', 'Image storage is not configured')
  const base = `products/${crypto.randomUUID()}`
  await Promise.all(files.map(({ w, part }) => bucket.put(`${base}-${w}.webp`, new Uint8Array(part!.data), { httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' } })))
  const image = await addImage(useDb(event), actor, productId, { src: `r2:${base}`, ...meta.data })
  await purgeCatalogueCache()
  return image
})
