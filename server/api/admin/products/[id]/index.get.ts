import { uuidSchema } from '#shared/schemas/common'
import { adminGetProduct } from '../../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return adminGetProduct(useDb(event), paramValid(event, 'id', uuidSchema))
})
