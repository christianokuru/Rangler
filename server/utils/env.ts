import type { H3Event } from 'h3'
import { z } from 'zod'
import type { CloudflareEnv } from '../types/cloudflare'

const optional = z.string().trim().optional().transform(v => v || undefined)

const envSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_TRUSTED_ORIGINS: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  PAYSTACK_SECRET_KEY: optional,
  PAYSTACK_WEBHOOK_SECRET: optional,
  /** `mock` uses the built-in demo payment page; `paystack` uses Paystack test mode. */
  PAYMENTS_MODE: z.enum(['paystack', 'mock']).optional(),
  RESEND_API_KEY: optional,
  EMAIL_FROM: z.string().default('Ringler <orders@ringler.example>'),
  EMAIL_MARKETING_FROM: z.string().default('Ringler <hello@ringler.example>'),
  /** Show the dev mailbox page (local development only; never enable on a public deploy). */
  DEV_MAILBOX: optional,
  CART_COOKIE_SECRET: z.string().min(32),
  UNSUBSCRIBE_TOKEN_SECRET: z.string().min(32),
  ORDER_TOKEN_SECRET: z.string().min(32),
  TURNSTILE_SECRET_KEY: optional,
  NUXT_PUBLIC_TURNSTILE_SITE_KEY: optional,
  NUXT_PUBLIC_SITE_URL: z.url(),
  DATABASE_URL: optional,
})

export type AppEnv = z.infer<typeof envSchema> & {
  paymentsMode: 'paystack' | 'mock'
  isProduction: boolean
}

let cached: { source: unknown, env: AppEnv } | undefined

/** Reads and validates bindings + secrets. Works for requests and for scheduled tasks. */
export function readEnv(source: Record<string, unknown>): AppEnv {
  if (cached?.source === source) return cached.env
  const parsed = envSchema.safeParse(source)
  if (!parsed.success) {
    const fields = parsed.error.issues.map(i => i.path.join('.')).join(', ')
    throw new Error(`Invalid or missing environment variables: ${fields}`)
  }
  const data = parsed.data
  const hasPaystack = Boolean(data.PAYSTACK_SECRET_KEY?.startsWith('sk_test_'))
  const env: AppEnv = {
    ...data,
    paymentsMode: data.PAYMENTS_MODE ?? (hasPaystack ? 'paystack' : 'mock'),
    isProduction: data.NUXT_PUBLIC_SITE_URL.startsWith('https://'),
  }
  if (env.paymentsMode === 'paystack' && !hasPaystack) {
    // Test mode only in this build: refuse live keys outright.
    throw new Error('PAYMENTS_MODE=paystack needs a Paystack TEST secret key (sk_test_...)')
  }
  cached = { source, env }
  return env
}

export function cloudflareEnv(event: H3Event): CloudflareEnv {
  return event.context.cloudflare?.env ?? (process.env as CloudflareEnv)
}

export function useEnv(event: H3Event): AppEnv {
  return readEnv(cloudflareEnv(event))
}
