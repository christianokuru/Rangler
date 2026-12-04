import { uuidSchema } from '#shared/schemas/common'
import { cancelOrderSchema } from '#shared/schemas/admin'
import { cancelOrder } from '../../../../services/orders'
import { audit } from '../../../../services/audit'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const id = paramValid(event, 'id', uuidSchema)
  const { reason } = await readValid(event, cancelOrderSchema)
  const db = useDb(event)
  const result = await cancelOrder({ db, env: useEnv(event), provider: usePaymentProvider(event) }, id, reason, `admin:${actor.email}`)
  await audit(db, actor, 'order.cancel', 'order', id, { reason })
  event.waitUntil(flushOutbox(event))
  return result
})
