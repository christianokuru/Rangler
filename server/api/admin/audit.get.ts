import { adminListQuery } from '#shared/schemas/admin'
import { adminListAudit } from '../../services/admin-reports'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return adminListAudit(useDb(event), queryValid(event, adminListQuery))
})
