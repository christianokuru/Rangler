import { unsubscribeSchema } from '#shared/schemas/store'
import { applyUnsubscribeToken } from '../../services/unsubscribe'

/** From the unsubscribe page. No sign-in. The same answer for every valid token (no email enumeration). */
export default defineApiHandler(async (event) => {
  await rateLimit(event, 'unsubscribe', { max: 30, windowSeconds: 600 })
  const { token, action } = await readValid(event, unsubscribeSchema)
  const ok = await applyUnsubscribeToken(useDb(event), useEnv(event), token, action, 'unsubscribe_link')
  if (!ok) throw new AppError('VALIDATION', 'This link is invalid or has expired. You can manage emails from your account, or reply to any email and we’ll remove you.')
  return { ok: true, subscribed: action === 'resubscribe' }
})
