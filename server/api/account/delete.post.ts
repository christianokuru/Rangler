import { z } from 'zod'
import { deleteUserAccount } from '../../services/privacy'

const bodySchema = z.object({ confirm: z.literal('DELETE', { error: 'Type DELETE to confirm' }) })

export default defineApiHandler(async (event) => {
  const sessionUser = await requireUser(event)
  if (sessionUser.role === 'admin') throw new AppError('FORBIDDEN', 'Admin accounts are removed by another admin')
  await readValid(event, bodySchema)
  await deleteUserAccount(useDb(event), sessionUser.id)
  deleteCookie(event, 'better-auth.session_token', { path: '/' })
  deleteCookie(event, '__Secure-better-auth.session_token', { path: '/' })
  deleteCookie(event, 'better-auth.session_data', { path: '/' })
  deleteCookie(event, '__Secure-better-auth.session_data', { path: '/' })
  return { ok: true }
})
