import { uuidSchema } from '#shared/schemas/common'
import { variantUpdateSchema } from '#shared/schemas/admin'
import { updateVariant } from '../../../../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  const actor = await requireAdminActor(event)
  const productId = paramValid(event, 'id', uuidSchema)
  const variantId = paramValid(event, 'variantId', uuidSchema)
  const variant = await updateVariant(useDb(event), actor, productId, variantId, await readValid(event, variantUpdateSchema))
  await purgeCatalogueCache()
  return variant
})
