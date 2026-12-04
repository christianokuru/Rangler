import { z } from 'zod'
import { uuidSchema, optionalText } from '#shared/schemas/common'
import { changeOrderStatus } from '../../../../services/orders'
import { audit } from '../../../../services/audit'

const bodySchema = z.object({ status: z.enum(['fulfilled', 'shipped', 'delivered']), note: optionalText(300) }).strict()

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const id = paramValid(event, 'id', uuidSchema)
  const { status, note } = await readValid(event, bodySchema)
  const db = useDb(event)
  const result = await changeOrderStatus({ db, env: useEnv(event) }, id, status, `admin:${actor.email}`, note)
  await audit(db, actor, 'order.status', 'order', id, { status: { from: result.from, to: result.to } })
  event.waitUntil(flushOutbox(event))
  return result
})
