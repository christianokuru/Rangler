import { uuidSchema } from '#shared/schemas/common'
import { refundSchema } from '#shared/schemas/admin'
import { refundOrder } from '../../../../services/orders'
import { audit } from '../../../../services/audit'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const id = paramValid(event, 'id', uuidSchema)
  const input = await readValid(event, refundSchema)
  const db = useDb(event)
  const result = await refundOrder({ db, env: useEnv(event), provider: usePaymentProvider(event) }, id, input, `admin:${actor.email}`)
  await audit(db, actor, 'order.refund', 'order', id, { amountKobo: input.amountKobo, reason: input.reason, restockItems: input.restockItems })
  event.waitUntil(flushOutbox(event))
  return result
})
