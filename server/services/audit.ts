import { auditLog } from '../db/schema'
import type { DbOrTx } from '../utils/db'

export interface Actor {
  id: string
  email: string
}

export async function audit(db: DbOrTx, actor: Actor, action: string, entityType: string, entityId: string | null, changes?: Record<string, unknown>) {
  await db.insert(auditLog).values({ actorUserId: actor.id, actorEmail: actor.email, action, entityType, entityId, changes: changes ?? null })
}

/** Field-level diff of two flat objects, for the audit log. */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>): Record<string, { from: unknown, to: unknown }> {
  const out: Record<string, { from: unknown, to: unknown }> = {}
  for (const key of Object.keys(after)) {
    const from = before[key]
    const to = after[key]
    if (JSON.stringify(from) !== JSON.stringify(to)) out[key] = { from, to }
  }
  return out
}
