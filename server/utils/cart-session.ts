import type { H3Event } from 'h3'
import { useDb } from './db'
import { useEnv } from './env'
import { signValue, unsignValue } from './crypto'
import { getSessionUser } from './auth'
import { cartExists, createCart, findUserCart, mergeGuestCart } from '../services/cart'

const COOKIE = 'rg_cart'
const MAX_AGE = 60 * 60 * 24 * 30

async function readGuestCartId(event: H3Event): Promise<string | null> {
  const env = useEnv(event)
  return unsignValue(env.CART_COOKIE_SECRET, 'cart', getCookie(event, COOKIE))
}

async function writeGuestCookie(event: H3Event, cartId: string) {
  const env = useEnv(event)
  setCookie(event, COOKIE, await signValue(env.CART_COOKIE_SECRET, 'cart', cartId), {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  })
}

/**
 * The current cart id: the user's cart when signed in (merging any guest cart into it once),
 * otherwise the guest cart from the signed cookie. Creates one only when `create` is true.
 */
export async function resolveCartId(event: H3Event, options: { create: boolean }): Promise<{ cartId: string | null, userId: string | null }> {
  const db = useDb(event)
  const sessionUser = await getSessionUser(event)
  const guestId = await readGuestCartId(event)
  const validGuest = guestId && await cartExists(db, guestId) ? guestId : null

  if (sessionUser) {
    if (validGuest) {
      const merged = await mergeGuestCart(db, validGuest, sessionUser.id)
      deleteCookie(event, COOKIE, { path: '/' })
      return { cartId: merged, userId: sessionUser.id }
    }
    const existing = await findUserCart(db, sessionUser.id)
    return { cartId: existing ?? (options.create ? await createCart(db, sessionUser.id) : null), userId: sessionUser.id }
  }

  if (validGuest) return { cartId: validGuest, userId: null }
  if (!options.create) return { cartId: null, userId: null }
  const cartId = await createCart(db, null)
  await writeGuestCookie(event, cartId)
  return { cartId, userId: null }
}
