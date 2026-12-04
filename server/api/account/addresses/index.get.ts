import { desc, eq } from 'drizzle-orm'
import { addresses } from '../../../db/schema'

export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const sessionUser = await requireUser(event)
  const rows = await useDb(event).select().from(addresses).where(eq(addresses.userId, sessionUser.id)).orderBy(desc(addresses.isDefault), desc(addresses.createdAt))
  return rows.map(({ userId: _userId, ...a }) => a)
})
