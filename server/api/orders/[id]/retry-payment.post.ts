import { retryPayment } from '../../../services/orders'

export default defineApiHandler(async (event) => {
  await rateLimit(event, 'retry-payment', { max: 6, windowSeconds: 600 })
  const order = await requireOrderAccess(event)
  const authorizationUrl = await retryPayment({ db: useDb(event), env: useEnv(event), provider: usePaymentProvider(event), userId: null }, order)
  return { authorizationUrl }
})
