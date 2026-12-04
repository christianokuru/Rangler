# Attack surface: Ringler

Generated from the files in `server/api` and `server/routes` (59 routes, checked against this list on 4 Dec 2026; no undocumented routes).
Auth levels: **none**, **cart** (signed guest-cart cookie or session), **token** (order link token or owner), **customer** (session), **admin** (session + role `admin` + TOTP enrolled). Every state-changing `/api/*` request also needs a same-site `Origin` (CSRF), except the webhook, one-click unsubscribe and Better Auth (own origin check).

## Routes

| Method | Path | Auth | Input (Zod) | Returns |
|---|---|---|---|---|
| GET | /api/catalogue/home | none | – | featured cards, categories (cached 60 s) |
| GET | /api/catalogue/products | none | `catalogueQuery` (category, shape, metal, price, sort, q ≤80, cursor, limit ≤48) | cards, nextCursor, total (cached per validated query) |
| GET | /api/catalogue/products/:slug | none | slug regex | product, active variants with stock *state* (exact count only when ≤3), images, approved reviews, related |
| GET | /api/catalogue/categories/:slug | none | slug regex | name, description |
| GET | /api/search | none | `searchQuery` (q 1–80, limit ≤12) | cards |
| GET | /api/session | none | – | name, email, role of the caller, or null |
| GET | /api/cart | cart | zone enum | cart view (lines, totals, discount state) |
| POST | /api/cart/items | cart (created) | `addToCartSchema` (uuid, qty 1–5) | cart view; rate limit 60/min |
| PATCH | /api/cart/items/:id | cart | uuid; qty 0–5 | cart view (line must belong to caller's cart) |
| DELETE | /api/cart/items/:id | cart | uuid | cart view |
| POST | /api/cart/discount | cart | code `[A-Z0-9-]{2,32}` | cart view; rate limit 10 / 10 min |
| DELETE | /api/cart/discount | cart | – | cart view |
| POST | /api/cart/acknowledge | cart | – | cart view (marks current prices as seen) |
| POST | /api/checkout | cart | `checkoutSchema` (strict) | orderId, accessToken, authorizationUrl; rate limit 12 / 10 min |
| GET | /api/orders/:id | token | uuid + `t` | order detail (no internal ids beyond the order id) |
| GET | /api/orders/:id/payment-status | token | uuid + `t` | processing / failed (never marks paid) |
| POST | /api/orders/:id/retry-payment | token | uuid + `t` | new authorizationUrl; rate limit 6 / 10 min |
| POST | /api/webhooks/paystack | signature | raw body ≤64 KB, HMAC-SHA512, ±300 s | `{ received }` |
| GET/POST | /api/pay/demo/:reference | none (mock mode only; 404 otherwise) | reference regex; outcome enum | amount / redirect |
| GET | /api/account/me, /orders, /addresses | customer | cursor | own data only |
| POST | /api/account/addresses | customer | `addressSchema` | address (max 10) |
| DELETE | /api/account/addresses/:id | customer | uuid | ok (owner checked in WHERE) |
| PUT | /api/account/marketing | customer | `{ subscribed: boolean }` | state |
| GET | /api/account/export | customer | – | JSON download; 5/hour |
| POST | /api/account/delete | customer (not admin) | `{ confirm: 'DELETE' }` | ok |
| POST | /api/account/reviews | customer | `reviewSchema` | pending review (delivered orders only); 10/hour |
| POST | /api/unsubscribe | none | sealed token, action | same answer for any valid token; 30 / 10 min |
| POST | /api/unsubscribe/one-click | none (cross-site allowed) | sealed token | ok |
| POST | /api/analytics | consent cookie | event enum, uuid, int | recorded flag; 120 / 10 min |
| GET | /api/dev/mailbox | none, **404 unless DEV_MAILBOX and http** | – | outbox (local dev only) |
| ALL | /api/auth/* | Better Auth | Better Auth schemas | sessions; DB rate limits: magic link 5/10 min, password 5/5 min, 2FA 6/5 min |
| GET | /api/admin/dashboard, /meta, /products, /products/:id, /orders, /orders/:id, /discounts, /reviews, /audit | admin | cursor/limit ≤100 | admin data, `no-store` |
| POST/PUT/DELETE | /api/admin/products[/:id] | admin | strict product schemas, version for locking | product; audit-logged; cache purge |
| POST/PUT | /api/admin/products/:id/variants[/:variantId] | admin | strict variant schemas + version | variant; audit-logged |
| POST/DELETE | /api/admin/products/:id/images[/:imageId] | admin | multipart: 3 WebP ≤3 MB checked by magic bytes, alt, size | image; random R2 key |
| POST | /api/admin/orders/:id/status, /refund, /cancel | admin | strict schemas | result; audit-logged; customer emailed |
| POST/PATCH | /api/admin/discounts[/:id] | admin | strict | discount; audit-logged |
| PATCH | /api/admin/reviews/:id | admin | status enum | ok; audit-logged |
| GET | /img/products/:uuid-:w.webp | none | key regex | WebP from R2, `CSP: sandbox`, immutable |
| GET | /sitemap.xml, /robots.txt | none | – | text |

## Inputs

- **Forms**: checkout, sign-in (magic link / admin password / TOTP), account (addresses, marketing, delete), review, admin forms, discount code, search.
- **Query strings**: catalogue filters, search, cursor, order token `t` (moved to sessionStorage and stripped from the URL on load), unsubscribe `token`, `redirect` on sign-in (same-site relative paths only).
- **Headers**: `Origin`/`Sec-Fetch-Site` (CSRF), `cf-connecting-ip` (rate-limit key, hashed), `Paystack-Signature`, `x-paystack-signature`, `Content-Length` on uploads.
- **Cookies**: `rg_cart` (HMAC-signed cart id), Better Auth session cookies (HttpOnly, Secure in prod, SameSite=Lax), `rg_consent` (choice only).
- **Uploads**: admin images only.
- **Webhooks**: Paystack `charge.success`.

## Trust boundaries and sensitive flows

1. Browser → checkout: every price, discount and delivery fee is recomputed on the server; the client's `expectedTotalKobo` is only compared, never charged.
2. Paystack → webhook: signature → stored event key (idempotent) → Verify Transaction API → amount + currency check → paid. The redirect back to the site never changes order state.
3. Magic links: single use, 10 minutes, rate-limited; never sent to admin emails.
4. Admin: password + TOTP; sessions for admins can only be created by the 2FA verifier (database hook); every admin route re-checks role and `twoFactorEnabled`.
5. Unsubscribe: AES-GCM sealed token (email not visible, purpose-bound, 1-year expiry).
6. Data export / deletion: signed-in owner only; deletion anonymises orders.

## What the client bundle reveals

- Route names under `/api/*` (expected). No secrets: server code is in the Worker bundle only; `runtimeConfig.public` holds only the site URL, payments mode, Google/Turnstile flags.
- No source maps in production (`sourcemap: false`).
- `_payload` contains only catalogue data on cached pages; personal pages are client-rendered and `no-store`.
- Errors return `{ statusCode, message, data.code }`; no stack traces in production.
