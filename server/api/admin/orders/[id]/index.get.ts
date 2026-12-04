import { uuidSchema } from '#shared/schemas/common'
import { adminGetOrder } from '../../../../services/admin-reports'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return adminGetOrder(useDb(event), paramValid(event, 'id', uuidSchema))
})
