import type { H3Event } from 'h3'
import { z } from 'zod'
import { getOrderForViewer } from '../services/orders'

const tokenQuery = z.object({ t: z.string().max(200).optional() })

/** Loads an order the current visitor may see: their own (signed in) or with the order's secret link token. */
export async function requireOrderAccess(event: H3Event) {
  const orderId = paramValid(event, 'id', z.uuid())
  const { t } = queryValid(event, tokenQuery)
  const sessionUser = await getSessionUser(event)
  return getOrderForViewer(useDb(event), useEnv(event), orderId, { userId: sessionUser?.id ?? null, token: t })
}
