import { z } from 'zod'
import { listReviewsForModeration } from '../../../services/reviews'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  const { status } = queryValid(event, z.object({ status: z.enum(['pending', 'approved', 'rejected']).default('pending') }))
  return listReviewsForModeration(useDb(event), status)
})
