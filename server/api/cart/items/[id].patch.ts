import { updateCartItemSchema } from '#shared/schemas/store'
import { uuidSchema } from '#shared/schemas/common'
import { getCartView, updateItem } from '../../../services/cart'

export default defineApiHandler(async (event) => {
  const itemId = paramValid(event, 'id', uuidSchema)
  const { quantity } = await readValid(event, updateCartItemSchema)
  const { cartId } = await resolveCartId(event, { create: false })
  if (!cartId) throw new AppError('NOT_FOUND', 'Your bag is empty')
  const db = useDb(event)
  await updateItem(db, cartId, itemId, quantity)
  return getCartView(db, cartId)
})
