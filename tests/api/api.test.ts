/**
 * API tests against a running server: `API_BASE_URL=http://localhost:3100 npm test`.
 * Covers auth/permission failures, mass assignment and CSRF, which need the real HTTP stack.
 */
import { describe, expect, it } from 'vitest'

const base = process.env.API_BASE_URL!
const origin = { 'Origin': base, 'Content-Type': 'application/json' }
const call = (path: string, init: RequestInit = {}) => fetch(`${base}${path}`, { redirect: 'manual', ...init })

describe('public catalogue', () => {
  it('lists, filters, paginates and validates queries', async () => {
    const res = await call('/api/catalogue/products?limit=2&sort=price-asc')
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.items).toHaveLength(2)
    expect(body.items[0].fromPriceKobo).toBeLessThanOrEqual(body.items[1].fromPriceKobo)
    const next = await (await call(`/api/catalogue/products?limit=2&sort=price-asc&cursor=${body.nextCursor}`)).json()
    expect(next.items[0].id).not.toBe(body.items[0].id)
    expect((await call('/api/catalogue/products?limit=5000')).status).toBe(400)
    expect((await call(`/api/search?q=${'x'.repeat(500)}`)).status).toBe(400)
  })
  it('never exposes exact stock counts unless low', async () => {
    const body = await (await call('/api/catalogue/products/the-adaeze')).json()
    expect(JSON.stringify(body)).not.toContain('stockAvailable')
    expect(JSON.stringify(body)).not.toContain('stockReserved')
  })
})

describe('admin routes are refused for guests', () => {
  it.each(['/api/admin/dashboard', '/api/admin/orders', '/api/admin/products', '/api/admin/audit', '/api/admin/discounts'])('GET %s → 401', async (path) => {
    expect((await call(path)).status).toBe(401)
  })
  it('POST/PUT/DELETE also refused', async () => {
    expect((await call('/api/admin/products', { method: 'POST', headers: origin, body: '{}' })).status).toBe(401)
    expect((await call('/api/admin/products/00000000-0000-4000-8000-000000000000', { method: 'DELETE', headers: origin })).status).toBe(401)
  })
})

describe('account routes need sign-in', () => {
  it.each(['/api/account/me', '/api/account/orders', '/api/account/export'])('%s → 401', async (path) => {
    expect((await call(path)).status).toBe(401)
  })
})

describe('CSRF and input handling', () => {
  it('rejects state-changing requests from another origin', async () => {
    const res = await call('/api/cart/items', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': 'https://evil.example' }, body: JSON.stringify({ variantId: crypto.randomUUID(), quantity: 1 }) })
    expect(res.status).toBe(403)
  })
  it('rejects negative, zero and decimal quantities', async () => {
    for (const quantity of [-1, 0, 1.5, 99]) {
      const res = await call('/api/cart/items', { method: 'POST', headers: origin, body: JSON.stringify({ variantId: crypto.randomUUID(), quantity }) })
      expect(res.status, String(quantity)).toBe(400)
    }
  })
  it('rejects a checkout that carries its own total (mass assignment)', async () => {
    const res = await call('/api/checkout', { method: 'POST', headers: origin, body: JSON.stringify({ totalKobo: 1, status: 'paid' }) })
    expect(res.status).toBe(400)
  })
  it('rejects invalid JSON without leaking internals', async () => {
    const res = await call('/api/checkout', { method: 'POST', headers: origin, body: '{"a":' })
    const text = await res.text()
    expect(res.status).toBe(400)
    expect(text).not.toMatch(/at .*\.ts|node_modules|stack/i)
  })
})

describe('payment webhook', () => {
  it('rejects unsigned, badly signed and stale requests', async () => {
    const body = JSON.stringify({ event: 'charge.success', data: { reference: 'RG-FAKE', amount: 1 } })
    expect((await call('/api/webhooks/paystack', { method: 'POST', body })).status).toBe(401)
    expect((await call('/api/webhooks/paystack', { method: 'POST', body, headers: { 'paystack-signature': `t=${Math.floor(Date.now() / 1000)},v1=whk:${'a'.repeat(128)}` } })).status).toBe(401)
    expect((await call('/api/webhooks/paystack', { method: 'POST', body, headers: { 'x-paystack-signature': 'a'.repeat(128) } })).status).toBe(401)
  })
})

describe('orders and unsubscribe', () => {
  it('an order is not found without its token (no guessable IDs)', async () => {
    expect((await call('/api/orders/00000000-0000-4000-8000-000000000000')).status).toBe(404)
    expect((await call('/api/orders/not-a-uuid')).status).toBe(404)
  })
  it('a forged unsubscribe token is rejected without revealing anything', async () => {
    const res = await call('/api/unsubscribe', { method: 'POST', headers: origin, body: JSON.stringify({ token: 'A'.repeat(60), action: 'unsubscribe' }) })
    expect(res.status).toBe(400)
  })
})

describe('headers', () => {
  it('sends security headers and no-store on personal data', async () => {
    const res = await call('/api/cart')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('cache-control')).toContain('no-store')
  })
})
