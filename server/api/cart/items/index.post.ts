import { addToCartSchema } from '#shared/schemas/store'
import { addItem, getCartView } from '../../../services/cart'

export default defineApiHandler(async (event) => {
  const input = await readValid(event, addToCartSchema)
  await rateLimit(event, 'cart-write', { max: 60, windowSeconds: 60 })
  const { cartId } = await resolveCartId(event, { create: true })
  const db = useDb(event)
  await addItem(db, cartId!, input.variantId, input.quantity)
  return getCartView(db, cartId)
})
