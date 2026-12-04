import { orderDetail } from '../../../services/orders'

export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const order = await requireOrderAccess(event)
  return orderDetail(useDb(event), order)
})
