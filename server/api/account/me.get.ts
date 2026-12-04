import { canSendMarketing } from '../../services/consent'

export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const sessionUser = await requireUser(event)
  return {
    user: { name: sessionUser.name, email: sessionUser.email, image: sessionUser.image ?? null, role: sessionUser.role },
    marketing: await canSendMarketing(useDb(event), sessionUser.email),
  }
})
