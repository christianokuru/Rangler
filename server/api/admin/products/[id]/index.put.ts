import { uuidSchema } from '#shared/schemas/common'
import { productUpdateSchema } from '#shared/schemas/admin'
import { updateProduct } from '../../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const id = paramValid(event, 'id', uuidSchema)
  const product = await updateProduct(useDb(event), actor, id, await readValid(event, productUpdateSchema))
  await purgeCatalogueCache()
  return product
})
