/** Only same-site relative paths are allowed as post-sign-in destinations (no open redirects). */
export function safeRedirect(value: unknown, fallback = '/account'): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}
