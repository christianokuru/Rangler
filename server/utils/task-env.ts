import { dbFromEnv } from './db'
import { readEnv } from './env'

interface TaskContext {
  cloudflare?: { env: Record<string, unknown> }
}

/** Database + env for a scheduled task (there is no request). The caller must call `close()`. */
export function taskDeps(context: TaskContext | undefined) {
  const source = context?.cloudflare?.env ?? (globalThis as { __env__?: Record<string, unknown> }).__env__ ?? process.env
  const env = readEnv(source as Record<string, unknown>)
  const { db, close } = dbFromEnv(source as Record<string, unknown>)
  return { db, env, close }
}
