import { z } from 'zod'
import { DELIVERY_ZONE_CODES } from '#shared/utils/shipping'
import { getCartView } from '../../services/cart'

const query = z.object({ zone: z.enum(DELIVERY_ZONE_CODES).optional() })

export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { zone } = queryValid(event, query)
  const { cartId } = await resolveCartId(event, { create: false })
  return getCartView(useDb(event), cartId, zone)
})
