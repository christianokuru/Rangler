import { uuidSchema } from '#shared/schemas/common'
import { reviewModerationSchema } from '#shared/schemas/admin'
import { moderateReview } from '../../../services/reviews'
import { audit } from '../../../services/audit'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const id = paramValid(event, 'id', uuidSchema)
  const { status } = await readValid(event, reviewModerationSchema)
  const db = useDb(event)
  const review = await moderateReview(db, id, status)
  await audit(db, actor, `review.${status}`, 'review', id, { productId: review.productId })
  await purgeCatalogueCache()
  return { ok: true }
})
