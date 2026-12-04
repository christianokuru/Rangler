import { getCartView, setDiscountCode } from '../../../services/cart'

export default defineApiHandler(async (event) => {
  const { cartId } = await resolveCartId(event, { create: false })
  if (!cartId) return getCartView(useDb(event), null)
  const db = useDb(event)
  await setDiscountCode(db, cartId, null)
  return getCartView(db, cartId)
})
