import { reviewSchema } from '#shared/schemas/store'
import { submitReview } from '../../../services/reviews'

export default defineApiHandler(async (event) => {
  const sessionUser = await requireUser(event)
  await rateLimit(event, 'review', { max: 10, windowSeconds: 3600, key: sessionUser.id })
  const input = await readValid(event, reviewSchema)
  await submitReview(useDb(event), sessionUser.id, sessionUser.name, input)
  return { ok: true, status: 'pending' }
})
