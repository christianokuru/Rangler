import type { R2BucketBinding } from '../../types/cloudflare'

/** Serves uploaded product images from R2. Only our own WebP keys; never HTML, never user-chosen names. */
const KEY = /^products\/[0-9a-f-]{36}-(480|960|1600)\.webp$/

export default defineEventHandler(async (event) => {
  const key = getRouterParam(event, 'path') ?? ''
  if (!KEY.test(key)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const bucket = cloudflareEnv(event).R2 as R2BucketBinding | undefined
  const object = await bucket?.get(key)
  if (!object) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  setResponseHeaders(event, {
    'Content-Type': 'image/webp',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'ETag': object.httpEtag,
    'Content-Security-Policy': `default-src 'none'; sandbox`,
    'Content-Disposition': 'inline',
  })
  return object.body
})
