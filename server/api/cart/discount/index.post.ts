import { discountCodeSchema } from '#shared/schemas/store'
import { getCartView, setDiscountCode } from '../../../services/cart'

export default defineApiHandler(async (event) => {
  // Tight limit: discount codes are a brute-force target.
  await rateLimit(event, 'discount', { max: 10, windowSeconds: 600 })
  const { code } = await readValid(event, discountCodeSchema)
  const { cartId } = await resolveCartId(event, { create: false })
  if (!cartId) throw new AppError('CART_EMPTY', 'Add a ring to your bag first')
  const db = useDb(event)
  await setDiscountCode(db, cartId, code)
  return getCartView(db, cartId)
})
