import { acknowledgePrices, getCartView } from '../../services/cart'

export default defineApiHandler(async (event) => {
  const { cartId } = await resolveCartId(event, { create: false })
  const db = useDb(event)
  if (cartId) await acknowledgePrices(db, cartId)
  return getCartView(db, cartId)
})
