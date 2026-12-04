import { marketingToggleSchema } from '#shared/schemas/store'
import { canSendMarketing, recordMarketingConsent } from '../../services/consent'

export default defineApiHandler(async (event) => {
  const sessionUser = await requireUser(event)
  const { subscribed } = await readValid(event, marketingToggleSchema)
  const db = useDb(event)
  if (await canSendMarketing(db, sessionUser.email) !== subscribed) {
    await recordMarketingConsent(db, { email: sessionUser.email, userId: sessionUser.id, granted: subscribed, source: 'account' })
  }
  return { subscribed }
})
