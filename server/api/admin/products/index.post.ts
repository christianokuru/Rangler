import { productInputSchema } from '#shared/schemas/admin'
import { createProduct } from '../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const product = await createProduct(useDb(event), actor, await readValid(event, productInputSchema))
  await purgeCatalogueCache()
  return product
})
