import { count, eq } from 'drizzle-orm'
import { addressSchema } from '#shared/schemas/store'
import { addresses } from '../../../db/schema'

export default defineApiHandler(async (event) => {
  const sessionUser = await requireUser(event)
  const input = await readValid(event, addressSchema)
  const db = useDb(event)
  const [{ total } = { total: 0 }] = await db.select({ total: count() }).from(addresses).where(eq(addresses.userId, sessionUser.id))
  if (total >= 10) throw new AppError('CONFLICT', 'You can save up to 10 addresses')
  const [created] = await db.insert(addresses).values({ ...input, line2: input.line2 ?? null, landmark: input.landmark ?? null, userId: sessionUser.id, isDefault: total === 0 }).returning()
  const { userId: _userId, ...rest } = created!
  return rest
})
