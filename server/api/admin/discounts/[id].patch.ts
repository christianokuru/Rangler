import { z } from 'zod'
import { uuidSchema } from '#shared/schemas/common'
import { setDiscountActive } from '../../../services/discounts'
import { audit } from '../../../services/audit'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const id = paramValid(event, 'id', uuidSchema)
  const { active } = await readValid(event, z.object({ active: z.boolean() }).strict())
  const db = useDb(event)
  const updated = await setDiscountActive(db, id, active)
  await audit(db, actor, active ? 'discount.activate' : 'discount.deactivate', 'discount', id, { code: updated.code })
  return updated
})
