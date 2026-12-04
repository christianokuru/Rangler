import { z } from 'zod'
import { ANALYTICS_EVENTS, CONSENT_COOKIE } from '#shared/utils/constants'
import { recordAnalytics } from '../services/admin-reports'

const bodySchema = z.object({
  event: z.enum(ANALYTICS_EVENTS),
  productId: z.uuid().optional(),
  valueKobo: z.number().int().min(0).max(1e13).optional(),
})

/** First-party funnel counts. No cookies set, no IP or user stored. Accepted only with analytics consent. */
export default defineApiHandler(async (event) => {
  if (getCookie(event, CONSENT_COOKIE) !== 'analytics') return { recorded: false }
  await rateLimit(event, 'analytics', { max: 120, windowSeconds: 600 })
  const input = await readValid(event, bodySchema)
  await recordAnalytics(useDb(event), input)
  return { recorded: true }
})
