import { z } from 'zod'
import { applyUnsubscribeToken } from '../../services/unsubscribe'

/** RFC 8058 one-click unsubscribe (Gmail/Apple Mail button). POSTed cross-site by the mail provider. */
export default defineApiHandler(async (event) => {
  const { token } = queryValid(event, z.object({ token: z.string().min(20).max(400) }))
  await applyUnsubscribeToken(useDb(event), useEnv(event), token, 'unsubscribe', 'one_click')
  return { ok: true }
})
