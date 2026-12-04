/** Web Crypto helpers (Workers-compatible, no Node crypto). */

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function toHex(buffer: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('')
}

export function randomToken(bytes = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)))
}

export async function sha256Hex(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
}

async function hmacKey(secret: string, hash: 'SHA-256' | 'SHA-512') {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash }, false, ['sign'])
}

export async function hmacHex(secret: string, message: string, hash: 'SHA-256' | 'SHA-512' = 'SHA-256'): Promise<string> {
  const key = await hmacKey(secret, hash)
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(message)))
}

/** Constant-time string comparison (length is not secret here: all compared values are fixed-length digests). */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** `value.signature`, HMAC-SHA256 over a purpose-prefixed value so tokens can't be reused across features. */
export async function signValue(secret: string, purpose: string, value: string): Promise<string> {
  return `${value}.${(await hmacHex(secret, `${purpose}:${value}`)).slice(0, 43)}`
}

export async function unsignValue(secret: string, purpose: string, signed: string | undefined | null): Promise<string | null> {
  if (!signed) return null
  const dot = signed.lastIndexOf('.')
  if (dot <= 0) return null
  const value = signed.slice(0, dot)
  const expected = (await hmacHex(secret, `${purpose}:${value}`)).slice(0, 43)
  return safeEqual(signed.slice(dot + 1), expected) ? value : null
}

async function aesKey(secret: string) {
  const material = await crypto.subtle.digest('SHA-256', encoder.encode(`aes:${secret}`))
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
}

/** Encrypts + authenticates a small JSON payload (AES-GCM). Used for unsubscribe links, so no email is visible in the URL. */
export async function sealJson(secret: string, payload: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), encoder.encode(JSON.stringify(payload)))
  const out = new Uint8Array(iv.length + cipher.byteLength)
  out.set(iv)
  out.set(new Uint8Array(cipher), iv.length)
  return toBase64Url(out)
}

export async function unsealJson<T>(secret: string, token: string): Promise<T | null> {
  try {
    const bytes = fromBase64Url(token)
    if (bytes.length < 29) return null
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await aesKey(secret), bytes.slice(12))
    return JSON.parse(decoder.decode(plain)) as T
  }
  catch {
    return null
  }
}
