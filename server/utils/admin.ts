import type { H3Event } from 'h3'
import type { Actor } from '../services/audit'

/** Admin guard that also returns the audit-log actor. */
export async function requireAdminActor(event: H3Event): Promise<Actor> {
  const admin = await requireAdmin(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return { id: admin.id, email: admin.email }
}
