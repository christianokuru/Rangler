# Architecture — Ringler

Status: **Phase 0 draft, awaiting approval** · Last updated 2026-12-04

Ringler is a mobile-first ring store (engagement rings, wedding bands, couple sets) for customers in Nigeria, priced in NGN, paid through Paystack (test mode until go-live).

## 1. System diagram

```mermaid
flowchart LR
  subgraph Browser
    SF[Storefront / Account<br/>Nuxt 4 SSR + hydration]
    AD[Admin<br/>Nuxt UI Dashboard]
  end

  subgraph CF[Cloudflare]
    W[Worker: Nitro v2<br/>preset cloudflare_module]
    KV[(Workers KV<br/>Nitro cache storage)]
    R2[(R2: product images)]
    IMG[img.&lt;domain&gt;<br/>R2 custom domain + Image Transformations]
    HD[Hyperdrive<br/>pooled connections]
    CRON[Cron Triggers<br/>Nitro scheduled tasks]
    TS[Turnstile]
  end

  NEON[(Neon Postgres<br/>branches: main / dev / preview-*)]
  PS[Paystack<br/>hosted checkout + webhooks]
  RS[Resend<br/>transactional + marketing email]
  G[Google OAuth]

  SF -- HTTPS --> W
  AD -- HTTPS --> W
  SF -- images --> IMG --> R2
  W -- SWR/ISR cache --> KV
  W -- per-request pg Client --> HD --> NEON
  W -- admin uploads --> R2
  W -- initialize / verify / refund --> PS
  PS -- signed webhook --> W
  SF -- redirect to pay --> PS
  W -- send via waitUntil / outbox --> RS
  W -- OAuth --> G
  CRON --> W
  SF -- token --> TS
  W -- siteverify --> TS
```

**Key rules**
- The Worker is **stateless**. All state is in Postgres (Neon), R2 or KV.
- **One DB client per request**: `useDb(event)` builds a `pg` `Client` from `event.context.cloudflare.env.HYPERDRIVE.connectionString`, wraps it with `drizzle-orm/node-postgres`, and closes it with `event.waitUntil(client.end())`. Cloudflare documents `pg` (node-postgres) as the supported driver for Drizzle over Hyperdrive; Postgres.js + Drizzle over Hyperdrive is a known issue.
- **One Better Auth instance per request**: `useAuth(event)` builds `betterAuth()` from the per-request Drizzle client. Nothing DB- or auth-related lives at module scope.
- Bindings are read from `event.context.cloudflare.env` (Nitro v2, stable). No Nitro v3.
- The direct (non-pooled) Neon URL is used **only** by `drizzle-kit` migrations and the seed/admin CLI scripts, which run in Node on a developer machine or CI, never in the Worker.

## 2. Code layout

```
app/                    # Vue app (storefront, account, admin)
  components/           # small, single-purpose; admin/* and store/* subfolders
  composables/          # useCart, useConsent, useApi (createUseFetch), useMoney...
  layouts/              # default (store), checkout (focus mode), admin (UDashboardGroup)
  middleware/           # UX-only guards (auth, admin). Server checks are authoritative.
  pages/
server/
  api/                  # THIN handlers: validate (Zod) -> auth -> service -> response
  services/             # business logic: cart, pricing, checkout, orders, inventory,
                        # payments (paystack), emails, consent, discounts, search, audit
  db/
    schema/             # Drizzle schema (one file per aggregate)
    queries/            # reusable query builders
    migrations/         # drizzle-kit output (committed)
  utils/                # useDb, useAuth, requireUser, requireAdmin, errors, rateLimit,
                        # signing (HMAC), origin check, env
  tasks/                # Nitro scheduled tasks (stock release, outbox, retention, abandoned cart)
  middleware/           # security headers, origin/CSRF check, request id
  plugins/              # CSP hash plugin, error handler
shared/                 # used by BOTH app and server
  schemas/              # Zod schemas (single source for forms + server validation)
  types/
  utils/money.ts        # minor-unit arithmetic + formatting (NGN, kobo)
  utils/pricing.ts      # ONE price calculator for cart, checkout and orders
  constants.ts          # order states, shipping regions, limits
scripts/                # seed.ts, create-admin.ts (Node, direct Neon URL)
tests/unit, tests/api, tests/e2e
```

## 3. Request flows

### 3.1 Browse (home, category, product, search)
1. Request hits the Worker. `routeRules` mark catalogue pages `swr` (stale-while-revalidate) with **KV** as Nitro's `cache` storage.
2. Cache hit → HTML returned from KV immediately; revalidation runs in the background (`waitUntil`).
3. Cache miss → SSR: `catalogService` queries Postgres via Hyperdrive (indexed, cursor-paginated, no N+1), renders, stores in KV.
4. **Personalised data is never in cached HTML.** After hydration the client fetches `/api/cart/summary` (count) and `/api/catalog/variants/:id/stock` (live availability for the selected variant). Both are `Cache-Control: private, no-store`.
5. Images load from `img.<domain>` (R2 custom domain) through Cloudflare Image Transformations via `@nuxt/image` (`cloudflare` provider): AVIF/WebP, responsive `sizes`, explicit width/height, only the LCP image gets `priority`/`fetchpriority=high`.
6. Search: `/api/search/suggest?q=` (debounced 150 ms, min 2 chars, max 64 chars) and `/search?q=` use Postgres full-text search plus `pg_trgm` similarity so misspellings ("engagment") still match. Suggestion responses are cached for 60 s in KV per normalised query.

### 3.2 Cart
1. Guest: first add-to-cart creates a `carts` row and sets cookie `rg_cart` = `<cartId>.<HMAC-SHA256(cartId, CART_COOKIE_SECRET)>` (`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=30d`). Signed users: cart keyed by `user_id`.
2. All cart mutations go through `cartService`, which validates quantity (integer, 1..min(stock, per-order limit)), variant status and product status.
3. The cart response is always **re-priced on the server** by `shared/utils/pricing.ts` with live prices, stock, discount validity and shipping. Each line carries `priceChanged`, `stockIssue` (`out_of_stock` | `reduced`) and `unavailable` flags so the UI can explain changes. The customer is never silently charged a different amount.
4. On sign-in, `cartService.merge(guestCart, userCart)` combines items (same variant → quantities summed, capped at stock and per-order limit), then marks the guest cart `merged`.

### 3.3 Checkout
1. `/checkout` (guest by default): contact (email, phone) → delivery (address, state → shipping rate) → review & pay. Marketing opt-in checkbox is **unticked**.
2. Client sends `POST /api/checkout` with the form data and an **`Idempotency-Key`** header (UUID generated once per checkout attempt and kept in `sessionStorage`). No prices or totals are accepted from the client.
3. `checkoutService.placeOrder` runs **one Postgres transaction**:
   - re-price the cart from the DB (same pricing module);
   - if the server total differs from the total the customer last saw (`expectedTotalMinor` is sent only as a check), abort with `PRICE_CHANGED` and return the new breakdown — the customer confirms again;
   - for each line: conditional decrement `UPDATE product_variants SET stock_available = stock_available - $q WHERE id = $id AND stock_available >= $q AND is_active RETURNING ...`; zero rows → rollback with `OUT_OF_STOCK` (+ which line);
   - insert `stock_reservations` (expires in 30 min), `orders` (`pending_payment`), `order_items` (price/name/SKU snapshots), `order_events`;
   - redeem discount atomically: `UPDATE discount_codes SET redemptions = redemptions + 1 WHERE id = $id AND (max_redemptions IS NULL OR redemptions < max_redemptions) AND <dates valid>`; zero rows → rollback with `DISCOUNT_INVALID`;
   - insert `orders.idempotency_key` (unique). A duplicate key returns the **existing** order instead of creating another.
4. After commit, the server calls Paystack **Initialize Transaction** (amount in kobo from the order row, `reference` = order's payment reference, `callback_url` = `/checkout/return`, metadata = order id). The customer is redirected to Paystack's hosted checkout (card, bank transfer, USSD, Apple Pay where Paystack offers it). **Card data never touches our servers.**
5. If initialisation fails, the order stays `pending_payment`; the customer can retry payment for the same order (new Paystack reference, same order) until the reservation expires. The cart is kept until the order is paid.

### 3.4 Payment webhook (the only path to `paid`)
1. Paystack → `POST /api/webhooks/paystack`. Handler reads the **raw body** (`readRawBody`) before any parsing.
2. Verify the `Paystack-Signature` header with Web Crypto: `t` within ±300 s, HMAC-SHA512 of `` `${t}.${rawBody}` `` with `PAYSTACK_WEBHOOK_SECRET` (`whsec_…`), constant-time compare against every `v1` entry (supports secret rotation). Fallback during transition: legacy `x-paystack-signature` (HMAC-SHA512 of the raw body with `PAYSTACK_SECRET_KEY`) only while the new header is absent. Bad signature → 401, nothing stored.
3. Insert into `payment_events` with unique `(provider, event_key)`; a conflict means a repeat → respond 200 and stop (idempotent).
4. For `charge.success`: re-verify with Paystack **Verify Transaction** API (server → Paystack) and check `amount`, `currency` and `reference` against the order. Mismatch → flag order `payment_review`, alert admin, never mark paid.
5. In one transaction: if reservation still active → convert reservations, order `pending_payment → paid`, `order_events` row, cart `converted`. If the reservation **expired** → try to re-reserve stock; if stock is gone → order `cancelled`, automatic full refund via Paystack Refund API, customer emailed.
6. Respond 200 quickly; emails are queued in `email_outbox` and sent via `event.waitUntil`.
7. **Browser redirect** (`/checkout/return?reference=`) never changes order state. It looks up the order and redirects to `/orders/<number>?t=<token>`, which shows "Payment processing…" and polls `/api/orders/<number>/status` (backoff 1 s → 10 s, max 2 min) until the webhook marks it `paid`. If the webhook arrived first, it shows "Paid" immediately.

### 3.5 Admin
`/admin/**` pages use Nuxt UI dashboard components. Every `/api/admin/**` route calls `requireAdmin(event)` (role `admin` + two-factor verified session). Every write records an `audit_log` row (before/after) in the same transaction, and invalidates affected cache keys.

## 4. Caching strategy

| What | Where | TTL / strategy | Invalidation |
|---|---|---|---|
| Home, category, product, legal, size guide HTML | Nitro route cache → **KV** | `swr: 600` (serve stale, revalidate in background) | On product/category/price/stock-status change: `catalogCache.invalidate({ productSlug, categorySlugs })` deletes the KV keys for `/`, `/c/<slug>`, `/p/<slug>` and catalogue API handler keys |
| `/api/catalog/**` JSON (listings, product) | `defineCachedEventHandler` → KV | `maxAge: 60, swr: true`, key includes normalised query | Same invalidation helper (prefix delete) |
| Search suggestions | KV | 60 s | Expires naturally |
| Static assets `/_nuxt/**` | Workers static assets | `immutable`, 1 year (hashed filenames) | New deploy = new hashes |
| Images | `img.<domain>` (Cloudflare CDN) | 1 year, immutable (random keys; new upload = new key) | Not needed |
| Cart, checkout, account, orders, admin, auth, webhooks, unsubscribe | **Never cached** | `Cache-Control: private, no-store` set by route rules + server middleware | — |

**Cache-poisoning guards:** cache keys are built from path + an allow-list of query params (`sort`, `metal`, `size`, `min`, `max`, `cursor`, `q`), normalised and length-capped; all other params and all headers are ignored for keying; responses that read cookies or auth are excluded from cached routes (checked in Phase 8).

## 5. Environments

| Env | Worker | Database | Payments | Email |
|---|---|---|---|---|
| Local | `nuxt dev` (cloudflare-dev emulation; local KV/R2 simulators) | Neon `main` branch via `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | Paystack **test** keys; webhook tested with signed fixtures + on preview | Dev mailbox: emails written to `email_outbox`, viewable at a dev-only page (route excluded from production builds) |
| Preview / staging | `wrangler versions upload` → `*.workers.dev` preview URL, or a `staging` Worker | Neon branch `preview` (or per-PR branch) via its own Hyperdrive config | Paystack **test** | Resend (test domain / own inbox) |
| Production | `ringler` Worker on custom domain | Neon `main` via Hyperdrive | Paystack **live** — only after you switch keys yourself | Resend, verified domain |

## 6. Deploy pipeline

1. `npm ci` → `npm run lint` → `npm run typecheck` → `npm test` (Vitest) → `npm run build`.
2. Report server bundle size (`wrangler deploy --dry-run --outdir`; must stay well under the 10 MB compressed limit).
3. `npm run db:migrate` against the target Neon branch (direct URL, from CI secret).
4. `npx wrangler deploy` (production) or `npx wrangler versions upload` (preview).
5. Smoke test: `/api/health` (checks Hyperdrive, KV, R2 reachability; returns no internals), home, a product page.
6. Playwright E2E against preview.

Initially this runs locally via npm scripts (there is no Git remote yet). A GitHub Actions workflow file is included so it runs in CI as soon as a repository and its secrets exist.

**Rollback:** `npx wrangler rollback` to the previous Worker version. Migrations are additive (expand → migrate → contract), so the previous Worker version keeps working against the new schema. Neon point-in-time restore is the last resort for data.

## 7. Scheduled tasks (Nitro tasks → Cron Triggers)

> **Currently OFF (Dec 26):** `triggers.crons` and `nitro.scheduledTasks` are empty to save Neon free compute hours, so none of the jobs below run. Unpaid orders don't expire and failed emails aren't retried until they're turned back on (see the comments in `wrangler.jsonc` and `nuxt.config.ts`).

| Cron (UTC) | Task | Purpose |
|---|---|---|
| `0 */6 * * *` | `stock:release-expired` | Release reservations of `pending_payment` orders older than 30 min; order → `cancelled` (reason `payment_timeout`) |
| `0 */6 * * *` | `email:process-outbox` | Send/retry queued emails (exponential backoff, max 6 attempts), re-checking `canSendMarketing` for marketing emails at send time |
| `0 * * * *` | `marketing:abandoned-carts` | Queue one abandoned-cart email per cart idle > 2 h — only with an email **and** current marketing consent |
| `0 2 * * *` | `privacy:retention-cleanup` | Enforce retention periods (docs/privacy.md) |
