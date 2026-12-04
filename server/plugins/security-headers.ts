/**
 * Hash-based CSP for SSR pages (see docs/decisions.md D-08): every inline script Nuxt renders is hashed,
 * so cached HTML and its CSP header always match. Other security headers are set in
 * `server/middleware/1.security.ts` for every response.
 */
import { buildCsp } from '../utils/csp'

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi

async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  let binary = ''
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export default defineNitroPlugin((nitroApp) => {
  if (import.meta.dev) return

  nitroApp.hooks.hook('render:html', async (html, { event }) => {
    const parts = [...html.head, ...html.bodyPrepend, ...html.body, ...html.bodyAppend].join('\n')
    const hashes = new Set<string>()
    for (const match of parts.matchAll(INLINE_SCRIPT)) {
      const attrs = match[1] ?? ''
      if (/type=["']?application\/(ld\+)?json/i.test(attrs)) continue
      hashes.add(await sha256Base64(match[2] ?? ''))
    }
    event.context.cspHashes = [...hashes]
  })

  nitroApp.hooks.hook('render:response', (response, { event }) => {
    const env = event.context.cloudflare?.env ?? {}
    response.headers ??= {}
    // Don't advertise the framework (fingerprinting). Nuxt's renderer adds this after the middleware runs.
    delete response.headers['x-powered-by']
    response.headers['content-security-policy'] = buildCsp((event.context.cspHashes as string[]) ?? [], {
      turnstile: Boolean(env.NUXT_PUBLIC_TURNSTILE_SITE_KEY),
      production: String(env.NUXT_PUBLIC_SITE_URL ?? '').startsWith('https://'),
    })
  })
})
