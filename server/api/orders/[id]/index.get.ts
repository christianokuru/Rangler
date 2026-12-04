import { and, eq, isNotNull } from 'drizzle-orm'
import { reviews } from '../../../db/schema'
import { orderDetail } from '../../../services/orders'

export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const order = await requireOrderAccess(event)
  const db = useDb(event)
  const detail = await orderDetail(db, order)
  // Reviews: only the signed-in owner of a delivered order, once per ring.
  let reviewable: string[] = []
  let reviewSignIn = false
  if (order.status === 'delivered') {
    const user = await getSessionUser(event)
    if (user && order.userId === user.id) {
      const done = await db.select({ productId: reviews.productId }).from(reviews).where(and(eq(reviews.orderId, order.id), isNotNull(reviews.productId)))
      const reviewed = new Set(done.map(r => r.productId))
      reviewable = [...new Set(detail.items.map(i => i.productId).filter((p): p is string => Boolean(p) && !reviewed.has(p!)))]
    }
    else reviewSignIn = true
  }
  return { ...detail, reviewable, reviewSignIn }
})
