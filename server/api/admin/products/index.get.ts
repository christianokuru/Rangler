import { adminListQuery } from '#shared/schemas/admin'
import { adminListProducts } from '../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return adminListProducts(useDb(event), queryValid(event, adminListQuery))
})
