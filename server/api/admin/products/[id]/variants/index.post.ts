import { uuidSchema } from '#shared/schemas/common'
import { variantInputSchema } from '#shared/schemas/admin'
import { createVariant } from '../../../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const productId = paramValid(event, 'id', uuidSchema)
  const variant = await createVariant(useDb(event), actor, productId, await readValid(event, variantInputSchema))
  await purgeCatalogueCache()
  return variant
})
