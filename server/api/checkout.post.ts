import { checkoutSchema } from '#shared/schemas/store'
import { createOrder } from '../services/orders'

export default defineApiHandler(async (event) => {
  await rateLimit(event, 'checkout', { max: 12, windowSeconds: 600 })
  const input = await readValid(event, checkoutSchema)
  const { cartId, userId } = await resolveCartId(event, { create: false })
  if (!cartId) throw new AppError('CART_EMPTY', 'Your bag is empty')
  return createOrder({ db: useDb(event), env: useEnv(event), provider: usePaymentProvider(event), cartId, userId }, input)
})
