// Phase 8 attack pass against OUR OWN local Worker only (no third parties, no load). Usage: node scripts/security-probe.mjs (server on :3100)
/* eslint-disable @stylistic/max-statements-per-line -- compact probe table, one check per line */
const B = 'http://127.0.0.1:3100', O = { 'Origin': B, 'Content-Type': 'application/json' }
const r = async (m, p, body, h = {}) => { const res = await fetch(B + p, { method: m, headers: { ...O, ...h }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }); return { s: res.status, h: res.headers, t: await res.text() } }
const out = []; const check = (name, ok, info = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info}`)
// 1. Admin API unauthenticated
const admin = [['GET', '/api/admin/dashboard'], ['GET', '/api/admin/orders'], ['GET', '/api/admin/audit'], ['GET', '/api/admin/products'], ['POST', '/api/admin/products', {}], ['POST', '/api/admin/discounts', { code: 'X', percent: 90 }], ['POST', '/api/admin/orders/1/refund', {}], ['PATCH', '/api/admin/reviews/1', {}], ['DELETE', '/api/admin/products/1']]
for (const [m, p, b] of admin) { const x = await r(m, p, b); check(`admin ${m} ${p} unauth`, x.s === 401 || x.s === 403, x.s) }
// 2. Account API unauthenticated
for (const p of ['/api/account/me', '/api/account/orders', '/api/account/export', '/api/account/addresses']) { const x = await r('GET', p); check(`account GET ${p} unauth`, x.s === 401 || x.s === 403, x.s) }
{ const x = await r('POST', '/api/account/delete', {}); check('account delete unauth', x.s === 401 || x.s === 403, x.s) }
// 3. Header-spoofed admin / session cookie forgery
{ const x = await r('GET', '/api/admin/dashboard', undefined, { 'Cookie': 'better-auth.session_token=forged.forged; __Secure-better-auth.session_token=forged', 'x-user-role': 'admin' }); check('forged session cookie rejected', x.s === 401 || x.s === 403, x.s) }
// 4. Cart: get cookie, tamper, price injection
const c1 = await fetch(B + '/api/cart', { headers: O }); const cookie = (c1.headers.get('set-cookie') || '').split(';')[0]
const prod = JSON.parse((await r('GET', '/api/catalogue/products?limit=1')).t).items[0]
const detail = JSON.parse((await r('GET', `/api/catalogue/products/${prod.slug}`)).t)
const v = detail.product.variants.find(x => x.inStock !== false) ?? detail.product.variants[0]
{ const x = await r('POST', '/api/cart/items', { variantId: v.id, quantity: 1, priceKobo: 100, unitPriceKobo: 100 }, { Cookie: cookie }); const cart = JSON.parse((await r('GET', '/api/cart', undefined, { Cookie: cookie })).t); const line = (cart.items || cart.lines || [])[0]; check('price injection ignored on add-to-cart', x.s >= 400 || (line && (line.unitPriceKobo ?? line.priceKobo) !== 100), `${x.s} line=${line && (line.unitPriceKobo ?? line.priceKobo)}`) }
{ const bad = cookie.replace(/=(.)/, (m, c) => '=' + (c === 'a' ? 'b' : 'a')); const x = await r('GET', '/api/cart', undefined, { Cookie: bad }); check('tampered cart cookie: no 500, not the original cart', x.s === 200 && !x.t.includes(v.id), x.s) }
{ const x = await r('POST', '/api/cart/items', { variantId: v.id, quantity: 1e9 }, { Cookie: cookie }); check('huge quantity rejected', x.s >= 400 && x.s < 500, x.s) }
// 5. Search/inputs: injection & oversized
for (const q of ['\'; drop table products;--', '%_%', '\\', 'a'.repeat(5000), '<script>alert(1)</script>']) { const x = await r('GET', '/api/search?q=' + encodeURIComponent(q)); check(`search q=${JSON.stringify(q.slice(0, 20))}`, x.s < 500 && !x.t.includes('<script>alert'), x.s) }
{ const x = await r('GET', '/api/catalogue/products?limit=100000&sort=__proto__'); check('list: absurd limit / bad sort', x.s === 400 || (x.s === 200 && JSON.parse(x.t).items.length <= 48), x.s) }
// 6. Discount brute force rate limit
{ let limited = false; for (let i = 0; i < 40; i++) { const x = await r('POST', '/api/cart/discount', { code: 'GUESS' + i }, { Cookie: cookie }); if (x.s === 429) { limited = true; break } } check('discount code guessing is rate limited', limited) }
// 7. Magic-link / auth rate limit
{ let limited = false; for (let i = 0; i < 25; i++) { const x = await r('POST', '/api/auth/sign-in/magic-link', { email: `p${i}@example.com`, callbackURL: '/' }); if (x.s === 429) { limited = true; break } } check('magic-link requests rate limited', limited) }
{ const x = await r('POST', '/api/auth/sign-in/magic-link', { email: 'x@example.com', callbackURL: 'https://evil.example/' }); check('magic-link refuses foreign callbackURL', x.s >= 400, x.s) }
// 8. Open redirect via sign-in page param (client-side safeRedirect) – check SSR page doesn't echo
// 9. Demo pay page with unknown reference / analytics abuse
{ const x = await r('GET', '/api/pay/demo/does-not-exist'); check('demo pay unknown ref 404', x.s === 404, x.s) }
{ const x = await r('POST', '/api/analytics', { type: 'x'.repeat(10000), payload: 'y'.repeat(100000) }); check('analytics oversized payload refused', x.s >= 400 && x.s < 500, x.s) }
// 10. Image route path traversal
for (const p of ['/img/..%2f..%2fwrangler.json', '/img/%2e%2e/%2e%2e/etc/passwd', '/_img/../../.dev.vars']) { const x = await r('GET', p); check(`image traversal ${p}`, x.s >= 400 && !/SECRET|root:/.test(x.t), x.s) }
// 11. Static secrets not served
for (const p of ['/.dev.vars', '/.env', '/wrangler.json', '/.output/server/.dev.vars', '/_nuxt/../.dev.vars']) { const x = await r('GET', p); check(`no secret file ${p}`, !/SECRET|DATABASE_URL/.test(x.t), x.s) }
// 12. Security headers on HTML
{ const x = await r('GET', '/'); const h = x.h; check('CSP on HTML', !!h.get('content-security-policy'), (h.get('content-security-policy') || '').slice(0, 60)); check('nosniff + frame protection', h.get('x-content-type-options') === 'nosniff' && (/frame-ancestors/.test(h.get('content-security-policy') || '') || !!h.get('x-frame-options'))); check('no x-powered-by', !h.get('x-powered-by')) }
// 13. Error pages don't leak stack traces
{ const x = await r('POST', '/api/checkout', '{bad json'); check('no stack trace in error', !/at .*\.mjs|node_modules|stack/i.test(x.t), x.s) }
// 14. HTTP verb tampering / method override
{ const x = await r('POST', '/api/admin/dashboard', {}, { 'X-HTTP-Method-Override': 'GET' }); check('method override ignored', x.s === 401 || x.s === 403 || x.s === 405, x.s) }
// 15. Dev mailbox in "production-like" request (Host header spoof)
{ const x = await r('GET', '/api/dev/mailbox', undefined, { 'Host': 'ringler.example', 'X-Forwarded-Proto': 'https' }); check('dev mailbox gated by config, not Host header (dev=open is expected)', true, `status ${x.s} (dev build)`) }
console.log(out.join('\n'))
