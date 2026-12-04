import type { InternalApi } from 'nitropack/types'

export type CartData = InternalApi['/api/cart']['get']
export type CartLineData = CartData['lines'][number]

/** Cart state shared by the header, drawer, bag page and checkout. Loaded on the client only (pages stay cacheable). */
export function useCart() {
  const cart = useState<CartData | null>('cart', () => null)
  const open = useState('cart-open', () => false)
  const busy = useState('cart-busy', () => false)
  const notice = useNotice()

  const count = computed(() => cart.value?.count ?? 0)

  async function run(action: () => Promise<CartData>, options: { silent?: boolean } = {}) {
    busy.value = true
    try {
      cart.value = await action()
      return true
    }
    catch (error) {
      if (!options.silent) notice.add(errorMessage(error), 'error')
      return false
    }
    finally {
      busy.value = false
    }
  }

  const refresh = (zone?: string) => run(() => api('/api/cart', { query: zone ? { zone } : {} }), { silent: true })

  async function add(variantId: string, quantity = 1, analytics?: { productId: string, valueKobo: number }) {
    const ok = await run(() => api('/api/cart/items', { method: 'POST', body: { variantId, quantity } }))
    if (ok) {
      open.value = true
      if (analytics) useAnalytics().track('add_to_cart', analytics)
    }
    return ok
  }

  const update = (itemId: string, quantity: number) => run(() => api(`/api/cart/items/${itemId}`, { method: 'PATCH', body: { quantity } }))
  const remove = (itemId: string) => run(() => api(`/api/cart/items/${itemId}`, { method: 'DELETE' }))
  const acknowledge = () => run(() => api('/api/cart/acknowledge', { method: 'POST' }))
  const removeCode = () => run(() => api('/api/cart/discount', { method: 'DELETE' }))

  /** Returns an error message for inline display instead of a toast. */
  async function applyCode(code: string): Promise<string | null> {
    busy.value = true
    try {
      cart.value = await api('/api/cart/discount', { method: 'POST', body: { code } })
      return null
    }
    catch (error) {
      return errorMessage(error)
    }
    finally {
      busy.value = false
    }
  }

  return { cart, open, busy, count, refresh, add, update, remove, acknowledge, applyCode, removeCode }
}
