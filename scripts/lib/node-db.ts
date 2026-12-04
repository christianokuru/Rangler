/**
 * Node-only database client for scripts and tests (never imported by the Worker).
 *
 * Default: node-postgres over TCP, the same driver the Worker uses through Hyperdrive.
 * PG_TRANSPORT=neon-ws: Neon's WebSocket driver over HTTPS (port 443), for sandboxes that block
 * outbound port 5432. It honours HTTPS_PROXY. Both drivers speak the same Drizzle API, transactions included.
 */
import { createDb, type Db } from '../../server/utils/db'
import * as schema from '../../server/db/schema'

export async function createNodeDb(url: string): Promise<{ db: Db, close: () => Promise<void>, transport: 'tcp' | 'neon-ws' }> {
  if (process.env.PG_TRANSPORT !== 'neon-ws') return { ...createDb(url), transport: 'tcp' }

  const [{ Pool, neonConfig }, { drizzle }, { default: WebSocket }] = await Promise.all([
    import('@neondatabase/serverless'),
    import('drizzle-orm/neon-serverless'),
    import('ws'),
  ])
  const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy
  if (proxy) {
    const { HttpsProxyAgent } = await import('https-proxy-agent')
    const agent = new HttpsProxyAgent(proxy)
    neonConfig.webSocketConstructor = class extends WebSocket {
      constructor(address: string, protocols?: string | string[]) {
        super(address, protocols, { agent })
      }
    } as unknown as typeof WebSocket
  }
  else {
    neonConfig.webSocketConstructor = WebSocket
  }
  const pool = new Pool({ connectionString: url, max: 3 })
  const db = drizzle({ client: pool, schema }) as unknown as Db
  return { db, close: () => pool.end(), transport: 'neon-ws' }
}
