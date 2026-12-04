/**
 * The subset of Cloudflare binding types this app uses. Kept small on purpose instead of pulling in
 * the full workers-types package (which conflicts with DOM lib types in the Nuxt server tsconfig).
 */
export interface HyperdriveBinding {
  connectionString: string
}

export interface R2ObjectBody {
  body: ReadableStream
  httpEtag: string
  size: number
  httpMetadata?: { contentType?: string, cacheControl?: string }
}

export interface R2BucketBinding {
  get(key: string): Promise<R2ObjectBody | null>
  put(key: string, value: ArrayBuffer | Uint8Array | ReadableStream, options?: { httpMetadata?: { contentType?: string, cacheControl?: string } }): Promise<unknown>
  delete(key: string | string[]): Promise<void>
}

export interface KVBinding {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
  delete(key: string): Promise<void>
}

export interface CloudflareEnv {
  HYPERDRIVE?: HyperdriveBinding
  R2?: R2BucketBinding
  KV?: KVBinding
  [key: string]: unknown
}

export interface CloudflareContext {
  waitUntil(promise: Promise<unknown>): void
}

declare module 'h3' {
  interface H3EventContext {
    cloudflare?: { env: CloudflareEnv, context: CloudflareContext }
  }
}
