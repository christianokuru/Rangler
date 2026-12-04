import { uuidSchema } from '#shared/schemas/common'
import { R2_WIDTHS } from '#shared/utils/images'
import { removeImage } from '../../../../../services/admin-catalogue'
import type { R2BucketBinding } from '../../../../../types/cloudflare'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const productId = paramValid(event, 'id', uuidSchema)
  const imageId = paramValid(event, 'imageId', uuidSchema)
  const removed = await removeImage(useDb(event), actor, productId, imageId)
  const bucket = cloudflareEnv(event).R2 as R2BucketBinding | undefined
  if (bucket && removed.src.startsWith('r2:')) {
    const base = removed.src.slice(3)
    event.waitUntil(bucket.delete(R2_WIDTHS.map(w => `${base}-${w}.webp`)))
  }
  await purgeCatalogueCache()
  return { ok: true }
})
