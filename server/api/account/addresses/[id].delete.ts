import { and, eq } from 'drizzle-orm'
import { uuidSchema } from '#shared/schemas/common'
import { addresses } from '../../../db/schema'

export default defineApiHandler(async (event) => {
  const sessionUser = await requireUser(event)
  const id = paramValid(event, 'id', uuidSchema)
  const [removed] = await useDb(event).delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, sessionUser.id))).returning({ id: addresses.id })
  if (!removed) throw new AppError('NOT_FOUND', 'Address not found')
  return { ok: true }
})
