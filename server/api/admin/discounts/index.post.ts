import { discountInputSchema } from '#shared/schemas/admin'
import { createDiscountCode } from '../../../services/discounts'
import { audit } from '../../../services/audit'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const input = await readValid(event, discountInputSchema)
  const db = useDb(event)
  const created = await createDiscountCode(db, input)
  await audit(db, actor, 'discount.create', 'discount', created?.id ?? null, { code: input.code, type: input.type, value: input.value })
  return created
})
