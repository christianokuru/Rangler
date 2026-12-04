import { adminListDiscounts } from '../../../services/admin-reports'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return adminListDiscounts(useDb(event))
})
