import { z } from 'zod'
import { listOrdersForUser } from '../../services/orders'

export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const sessionUser = await requireUser(event)
  const { cursor } = queryValid(event, z.object({ cursor: z.iso.datetime().optional() }))
  return listOrdersForUser(useDb(event), sessionUser.id, 20, cursor)
})
