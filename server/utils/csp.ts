/** The page Content-Security-Policy (script hashes are computed per render by the security-headers plugin). */
export function buildCsp(scriptHashes: string[], options: { turnstile: boolean, production: boolean }): string {
  const turnstile = options.turnstile ? ' https://challenges.cloudflare.com' : ''
  return [
    `default-src 'self'`,
    `script-src 'self' ${scriptHashes.map(h => `'sha256-${h}'`).join(' ')}${turnstile}`.trim(),
    // Vue style bindings and Nuxt UI need inline styles; scripts stay hash-locked.
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: https://images.pexels.com`,
    `font-src 'self' data:`,
    `connect-src 'self'${turnstile}`,
    `frame-src${turnstile || ` 'none'`}`,
    `form-action 'self'`,
    `base-uri 'none'`,
    `object-src 'none'`,
    `frame-ancestors 'none'`,
    ...(options.production ? ['upgrade-insecure-requests'] : []),
  ].join('; ')
}
