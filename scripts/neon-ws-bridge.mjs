/**
 * Sandbox-only helper: listens on 127.0.0.1:<port> and tunnels raw Postgres traffic to Neon over
 * WebSockets (port 443, honours HTTPS_PROXY). Lets `wrangler dev` reach Neon where outbound 5432 is blocked.
 *   node scripts/neon-ws-bridge.mjs <neon-host> [port=6543]
 * Then point CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE at
 *   postgres://USER:PASSWORD@127.0.0.1:6543/ringler?sslmode=disable&options=endpoint%3D<ep-id>
 * TLS is end-to-end on the wss:// hop; the local hop never leaves the machine.
 */
import net from 'node:net'
import WebSocket from 'ws'
import { HttpsProxyAgent } from 'https-proxy-agent'

const [host, port = '6543'] = process.argv.slice(2)
if (!host) throw new Error('Usage: node scripts/neon-ws-bridge.mjs <neon-host> [port]')
const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy
const agent = proxy ? new HttpsProxyAgent(proxy) : undefined
const SSL_REQUEST = Buffer.from([0, 0, 0, 8, 4, 210, 22, 47])

net.createServer((sock) => {
  const ws = new WebSocket(`wss://${host}/v2?address=${host}:5432`, { agent })
  ws.binaryType = 'nodebuffer'
  const pending = []
  let first = true
  sock.on('data', (buf) => {
    if (first) {
      first = false
      // Refuse in-band TLS (the wss:// hop is already encrypted), like Neon's own driver does.
      if (buf.subarray(0, 8).equals(SSL_REQUEST)) {
        sock.write('N')
        buf = buf.subarray(8)
        if (!buf.length) return
      }
    }
    if (ws.readyState === WebSocket.OPEN) ws.send(buf)
    else pending.push(buf)
  })
  ws.on('open', () => {
    for (const b of pending.splice(0)) ws.send(b)
  })
  ws.on('message', d => sock.write(d))
  const end = () => {
    sock.destroy()
    ws.terminate()
  }
  ws.on('close', end)
  ws.on('error', end)
  sock.on('close', end)
  sock.on('error', end)
}).listen(Number(port), '127.0.0.1', () => console.log(`neon-ws-bridge on 127.0.0.1:${port} -> ${host}`))
