import { uuidSchema } from '#shared/schemas/common'
import { deleteProduct } from '../../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  await deleteProduct(useDb(event), actor, paramValid(event, 'id', uuidSchema))
  await purgeCatalogueCache()
  return { ok: true }
})
