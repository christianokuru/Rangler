import { adminListQuery } from '#shared/schemas/admin'
import { adminListOrders } from '../../../services/admin-reports'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return adminListOrders(useDb(event), queryValid(event, adminListQuery))
})
