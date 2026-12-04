/**
 * Baseline security headers on every response + CSRF protection for state-changing API calls.
 * The page CSP is added by the `security-headers` plugin; API responses get a locked-down CSP here.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])
/** Routes that legitimately receive cross-site POSTs: payment webhooks and RFC 8058 one-click unsubscribe. Better Auth checks its own origins. */
const ORIGIN_EXEMPT = [/^\/api\/webhooks\//, /^\/api\/unsubscribe\/one-click/, /^\/api\/auth\//]

export default defineEventHandler((event) => {
  const path = event.path.split('?')[0] ?? ''
  const env = event.context.cloudflare?.env ?? {}
  const production = String(env.NUXT_PUBLIC_SITE_URL ?? '').startsWith('https://')

  setResponseHeaders(event, {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    ...(production ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  })

  if (path.startsWith('/api/')) {
    setResponseHeader(event, 'Content-Security-Policy', `default-src 'none'; frame-ancestors 'none'`)
  }

  if (SAFE_METHODS.has(event.method) || !path.startsWith('/api/') || ORIGIN_EXEMPT.some(r => r.test(path))) return

  const origin = getRequestHeader(event, 'origin')
  const siteOrigin = new URL(String(env.NUXT_PUBLIC_SITE_URL ?? getRequestURL(event).origin)).origin
  const requestOrigin = getRequestURL(event).origin
  const fetchSite = getRequestHeader(event, 'sec-fetch-site')
  const allowed = origin ? origin === siteOrigin || origin === requestOrigin : fetchSite === 'same-origin'
  if (!allowed) {
    throw createError({ statusCode: 403, statusMessage: 'BAD_ORIGIN', message: 'Cross-site request blocked', data: { code: 'BAD_ORIGIN' } })
  }
})
