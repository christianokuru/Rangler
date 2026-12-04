import type { H3Event } from 'h3'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { admin, captcha, magicLink, twoFactor } from 'better-auth/plugins'
import { and, eq, isNull } from 'drizzle-orm'
import * as schema from '../db/schema'
import { orders } from '../db/schema'
import { magicLinkEmail } from '../services/email-templates'
import { deliverEmail, queueEmail } from '../services/email'
import { STORE_NAME } from '../../shared/utils/constants'
import { useDb } from './db'
import { useEnv } from './env'
import { AppError } from './errors'

/** Paths that are allowed to create a session for an admin account: password sign-in (2FA enrolment) and the 2FA verifiers. */
const ADMIN_SESSION_PATHS = ['/sign-in/email', '/two-factor/verify-totp', '/two-factor/verify-backup-code']

function buildAuth(event: H3Event) {
  const env = useEnv(event)
  const db = useDb(event)
  const trustedOrigins = [env.BETTER_AUTH_URL, ...(env.BETTER_AUTH_TRUSTED_ORIGINS?.split(',').map(s => s.trim()).filter(Boolean) ?? [])]
  const waitUntil = (promise: Promise<unknown>) => event.waitUntil(promise.catch(error => console.error('[auth background]', error)))

  return betterAuth({
    appName: STORE_NAME,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    trustedOrigins,
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification, twoFactor: schema.twoFactor, rateLimit: schema.rateLimit },
    }),
    // Customers never use passwords. Admin accounts get theirs from the CLI only (sign-up is disabled).
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    socialProviders: env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
      : {},
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    user: {
      additionalFields: { role: { type: 'string', input: false, defaultValue: 'customer' } },
      deleteUser: { enabled: false },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        '/sign-in/magic-link': { window: 600, max: 5 },
        '/sign-in/email': { window: 300, max: 5 },
        '/two-factor/*': { window: 300, max: 6 },
        '/magic-link/verify': { window: 60, max: 10 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      useSecureCookies: env.isProduction,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: env.isProduction },
      backgroundTasks: { handler: waitUntil },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, ctx) => {
            const [owner] = await db.select({ role: schema.user.role }).from(schema.user).where(eq(schema.user.id, session.userId)).limit(1)
            // Admins may only get a session through password + two-factor. This blocks magic-link and Google
            // sign-in for an admin email, which would otherwise skip the second factor.
            if (owner?.role === 'admin' && !ADMIN_SESSION_PATHS.includes(ctx?.path ?? '')) return false
          },
          after: async (session) => {
            const [owner] = await db.select({ email: schema.user.email, emailVerified: schema.user.emailVerified }).from(schema.user).where(eq(schema.user.id, session.userId)).limit(1)
            // Link earlier guest orders once we know the person controls the email address.
            if (owner?.emailVerified) {
              await db.update(orders).set({ userId: session.userId }).where(and(eq(orders.email, owner.email), isNull(orders.userId), isNull(orders.anonymisedAt)))
            }
          },
        },
      },
    },
    plugins: [
      admin({ defaultRole: 'customer', adminRoles: ['admin'] }),
      twoFactor({ issuer: STORE_NAME }),
      magicLink({
        expiresIn: 600,
        sendMagicLink: async ({ email, url }) => {
          const [owner] = await db.select({ role: schema.user.role }).from(schema.user).where(eq(schema.user.email, email.toLowerCase())).limit(1)
          if (owner?.role === 'admin') return // Silently: don't reveal which emails are admins.
          const id = await queueEmail(db, { to: email, kind: 'transactional', template: 'magic_link', email: magicLinkEmail(url, env.NUXT_PUBLIC_SITE_URL) })
          if (id) waitUntil(deliverEmail(db, env, id))
        },
      }),
      ...(env.TURNSTILE_SECRET_KEY
        ? [captcha({ provider: 'cloudflare-turnstile', secretKey: env.TURNSTILE_SECRET_KEY, endpoints: ['/sign-in/magic-link'] })]
        : []),
    ],
  })
}

export type Auth = ReturnType<typeof buildAuth>

/** Better Auth for this request (never module-scoped: it holds the request's DB client). */
const instances = new WeakMap<H3Event, Auth>()
const sessionUsers = new WeakMap<H3Event, SessionUser | null>()

export function useAuth(event: H3Event): Auth {
  const existing = instances.get(event)
  if (existing) return existing
  const auth = buildAuth(event)
  instances.set(event, auth)
  return auth
}

export type SessionUser = Auth['$Infer']['Session']['user']

export async function getSessionUser(event: H3Event): Promise<SessionUser | null> {
  if (sessionUsers.has(event)) return sessionUsers.get(event) ?? null
  const result = await useAuth(event).api.getSession({ headers: event.headers })
  const sessionUser = result?.user ?? null
  sessionUsers.set(event, sessionUser)
  return sessionUser
}

export async function requireUser(event: H3Event): Promise<SessionUser> {
  const sessionUser = await getSessionUser(event)
  if (!sessionUser) throw new AppError('UNAUTHENTICATED', 'Please sign in')
  if (sessionUser.banned) throw new AppError('FORBIDDEN', 'This account is disabled')
  return sessionUser
}

/** Admin with two-factor enrolled. Sessions for enrolled admins can only come from the 2FA verifiers (see hook above). */
export async function requireAdmin(event: H3Event): Promise<SessionUser> {
  const sessionUser = await requireUser(event)
  if (sessionUser.role !== 'admin') throw new AppError('FORBIDDEN', 'Not allowed')
  if (!sessionUser.twoFactorEnabled) throw new AppError('FORBIDDEN', 'Set up two-factor authentication first', { needsTwoFactor: true })
  return sessionUser
}
