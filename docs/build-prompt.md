# Build prompt: production e-commerce site on Nuxt 4 + Cloudflare Workers + Neon

Everything learned building **Ringler** (lab-grown diamond rings, Lagos), turned into a reusable prompt. Copy the prompt below into a new session, fill in the `<…>` brief, and keep the "Hard-won lessons" section: each item there cost a bug or an hour on Ringler.

---

## The prompt

```text
You are the lead engineer on a new e-commerce site. I supervise; you decide and execute.
Make the technical decisions yourself, commit and push after checks pass, deploy, verify
the live site, then report what you did in short, precise language. Ask me only for things
only I can provide (keys, domains, brand decisions, real contact details).

## 1. Brief (fill in)
- Store name / brand: <NAME>
- What it sells: <PRODUCTS>, with options: <e.g. metal, carat, size>
- Market: <CITY/COUNTRY>, currency <NGN|USD|GBP…>, VAT/tax rule: <e.g. 7.5% inclusive>
- Delivery: <zones and fees, free-delivery threshold>
- Payments: <Paystack | Flutterwave | Stripe>, start in MOCK/TEST mode until I give keys
- Email sender domain: <verified domain owned by THIS brand, or "none yet">
- Tone and look: <e.g. quiet luxury, serif headings, warm paper background>
- Real contact details: <WhatsApp, email, phone> (otherwise placeholders, flagged in the report)
- Client or concept demo: <client|demo>

## 2. Stack (do not change without a written reason in docs/decisions.md)
- Nuxt 4 (SSR) on Cloudflare Workers: Nitro preset cloudflare-module, Workers Builds deploys `main`
- Neon Postgres via Cloudflare Hyperdrive, with Drizzle ORM and SQL migrations
- Better Auth: magic link for customers; email + password + mandatory TOTP 2FA for admins
- Cloudflare R2 (product images), KV (Nitro SWR page cache only, never sessions)
- Nuxt UI v4 in /admin only; hand-written CSS + Tailwind v4 on the storefront (small JS)
- Resend for email (outbox table + cron sender); Vitest (unit/service/API) + Playwright (e2e)
- Mobile first and a PWA from day one (manifest, maskable icons, service worker, offline page)

## 3. Non-negotiable architecture rules
- Prices, totals, discounts, VAT and delivery are computed on the server only. Reject any
  request body that carries its own totals (mass assignment).
- Store money as integer minor units (kobo/cents). Format only at the edge.
- Stock: reserve on checkout (with expiry, e.g. 30 min), consume on payment webhook,
  release via cron. Use row locks / conditional UPDATEs; never oversell.
- Orders are paid ONLY by a verified, signed webhook plus a server-side verify call. The
  redirect page just polls.
- Guest checkout is allowed. Order pages are opened with an unguessable signed token. Move
  the token to sessionStorage and strip it from the URL on first load. Link guest orders to
  the account when the same email signs in.
- Cart is identified by a signed, HttpOnly, Secure, SameSite=Lax cookie; one cart can never
  touch another cart's lines (cart id is in every WHERE).
- Admin edits use optimistic concurrency (a `version` column). A stale save returns 409
  with "someone else saved this; reload". No silent overwrites.
- Every admin mutation writes an audit-log row (who, what, before/after diff).
- Emails go through an outbox table with a dedupe key. A cron sends, retries with backoff,
  and marks failed after N attempts. Marketing email re-checks consent AT SEND TIME and
  carries List-Unsubscribe + List-Unsubscribe-Post (RFC 8058 one-click).
- Consent: cookie banner with "Reject all" as prominent as "Accept"; no analytics events
  without consent. Marketing opt-in is unticked by default, stored with history.
- Privacy: JSON data export and self-service account deletion. Delete the user, addresses,
  carts, sessions and their pending emails; keep orders for tax but anonymise them.
- Catalogue pages: SWR cache (e.g. 5 min). If the database is down, throw a FATAL 503 so an
  empty page is never cached.
- Security headers on every page: strict CSP with per-render script hashes, HSTS,
  frame-ancestors 'none', nosniff, referrer policy. Strip x-powered-by. Personal-data
  responses get Cache-Control: private, no-store.
- Rate limits: sign-in, magic-link requests, reviews, checkout, discount attempts.
- CSRF: state-changing requests must come from our Origin.
- Validation with zod at every API boundary; errors return field maps the UI highlights.

## 4. Features (all must work end to end, each with a UI; no API without a consumer)
Customer: home, category listing with filters + sort (state in URL), product page
(option buttons that update price, size select with sold-out disabled, size guide),
search with typo tolerance + live search panel, bag drawer (qty, remove, Esc and overlay
close, header count badge), bag page with discount codes (unknown/expired/min-spend
messages, case-insensitive), checkout (validation, zones, prefill when signed in, save
address, gift/plain packaging, marketing opt-in), payment (mock page in demo mode with
pay/decline outcomes, retry after decline), order page with timeline, account (orders,
addresses, email preferences, privacy export/delete), reviews from the owner of a
DELIVERED order (one per product, moderated), unsubscribe page with "resubscribe",
legal pages (privacy, terms, cookies, returns, delivery), contact, 404 page.
Admin: sign-in + forced 2FA enrolment (setup key + backup codes), dashboard (revenue,
status counts, low stock), orders (search, filter, status transitions with customer
note, partial refund with restock, cancel with full refund + restock), products
(create, edit, publish/draft/archive, details table, variants with SKU uniqueness,
inline price/stock/active edits, image upload converted to WebP sizes in R2 with alt
text required, delete), discount codes (percent/fixed, min subtotal, max uses, end date,
on/off), review moderation, audit log, security page.
Emails (all branded, with a plain-text part): magic link, order confirmation, out for
delivery (with rider note), delivered (invites a review), refund (labelled reason),
abandoned cart (marketing, consent-gated).
Crons: release expired reservations + queue abandoned-cart email; send outbox; nightly
privacy retention.

## 5. Quality bars
- Mobile first at 360-390 px: no horizontal scroll on any page.
- Initial JS on storefront pages ≤ 170 KB gzip; Nuxt UI only under /admin.
- Lighthouse mobile ≥ 95 performance, 100 accessibility/best practices/SEO.
  LCP < 2.5 s: hero image priority/eager + preload with the same srcset/sizes +
  preconnect (no crossorigin attribute) to any external image host. CLS < 0.1: every image
  has width/height or aspect-ratio.
- Accessibility: one h1 per page (admin sign-in too), a `main` landmark (admin layout too),
  labels on every input/select (including table-row inputs, named with the SKU), unique
  accessible names for repeated buttons, focus styles, reduced-motion respected.
- Motion (if wanted): Lenis smooth scroll + AOS fades, below-the-fold only, disabled for
  reduced-motion and in /admin; stop Lenis while a modal locks scrolling.

## 6. Environments and data
- Neon: main branch only, two databases: `<app>` (demo/live) and `<app>_test`.
- API and e2e tests create real orders: run them ONLY against a local worker pointed at
  the test database. Provide `npm run db:reset -- <url>` (refuses anything except the app DB
  or a *_test DB) that truncates and re-seeds.
- Seed: categories, realistic products with variants (some sold-out sizes), discount codes
  (one valid %, one fixed with min spend, one single-use, one expired), a test admin.
- Never commit .env / .dev.vars; never print secrets (including in test logs, aria
  snapshots or screenshots of filled password fields).

## 7. Deployment
- wrangler.jsonc holds bindings (HYPERDRIVE, R2, KV), non-secret vars, AND
  `"triggers": { "crons": [...] }` exactly matching nitro.scheduledTasks.
- Create Hyperdrive with `--caching-disabled`.
- Secrets via `wrangler secret bulk` (auth secret, cart/unsubscribe/order token secrets,
  RESEND_API_KEY, payment keys when given).
- Connect the repo to Workers Builds (build `npm run build`, deploy `npx wrangler deploy`).
  Push to `main` = deploy. After each deploy: poll the build API until success, then verify
  the live HTML/behaviour you changed.

## 8. Working loop
1. Write CLAUDE.md with these rules, README, docs/decisions.md (numbered decisions),
   docs/architecture.md, docs/threat-model.md, docs/setup-checklist.md.
2. Build in vertical slices; after each: lint (0 warnings), typecheck, unit + service tests,
   API tests and Playwright (mobile + desktop) against the test DB. Check exit codes of
   every step; never let a pipe or chain hide a failure.
3. One heavy job at a time (build, wrangler dev, typecheck, Playwright). Never raise
   --max-old-space-size; cut bundle weight instead (e.g. Nuxt Icon serverBundle: false).
4. Commit with a clear message, push to main, wait for the deploy, verify live.
5. Before calling it done, run the full QA pass in section 9 and the security pass in 10.

## 9. Final QA pass (act as customer and as admin)
Read-only checks on the live URL; anything that writes data on the same build pointed
at the test DB. Cover every bullet in section 4, plus: cron runs (trigger it with
`wrangler dev --test-scheduled` and `/__scheduled?cron=...`), consent-gated marketing
email (opted-in receives, not-opted-in is cancelled), unsubscribe link + one-click,
stock released on expiry/cancel, edit conflict between two admin tabs, customer session
refused on every admin route, deleted account's session is dead, PWA install + offline
page, every email rendered and read for copy mistakes. Write docs/qa-report.md: bugs found
and fixed, what was verified, what still needs the owner.

## 10. Security pass (our own app only; no DoS, no third parties)
Unsigned/badly signed/stale webhooks, forged order and unsubscribe tokens, IDOR on
orders/carts/addresses, negative/decimal/huge quantities, mass-assigned totals, invalid
JSON (no stack traces leaked), cross-origin POSTs, XSS in product descriptions and reviews
(rendered as text), non-image uploads, brute-force rate limits, security headers, npm
audit (fix with overrides where needed). Write docs/security-report.md.

## 11. Report format
Short. What changed, what was verified (with numbers: tests passed, scores), what's live
(URL + commit), and a "Needs you" list. No filler.
```

---

## Hard-won lessons (keep these in the prompt's spirit)

### Cloudflare
- **Hyperdrive caches SELECTs by default (up to 60 s).** Bag quantity updates looked ignored, and stale stock/orders appeared. Always create it with `--caching-disabled` for transactional apps.
- **Nitro `scheduledTasks` does not create Cloudflare cron triggers.** Add `triggers.crons` to `wrangler.jsonc` with the same strings, or nothing scheduled ever runs. Verify with `GET /accounts/{id}/workers/scripts/{name}/schedules`.
- **Workers Assets redirects `/page.html` to `/page` (307).** A service worker can't answer a navigation with a redirected response, so cache and serve `/offline`, not `/offline.html`.
- `public/_headers` works for static assets: set `/sw.js` to `Cache-Control: no-cache` and the manifest content type.
- SWR-cached pages will happily cache an empty page from a DB failure. Throw `createError({ statusCode: 503, fatal: true })` on upstream errors. After a bad run locally, clear `.output/server/.wrangler`.
- The first Workers Builds deploy may need a manual trigger: `POST /accounts/{id}/builds/triggers/{trigger}/builds {"branch":"main"}`. Check status with `GET /accounts/{id}/builds/workers/{script_tag}/builds?per_page=1`.

### Sandbox / tooling (cloud sessions)
- Port 5432 is blocked. For scripts and tests, use `@neondatabase/serverless` over WebSocket through the HTTPS proxy (`ws` + `https-proxy-agent`, behind `PG_TRANSPORT=neon-ws`). For `wrangler dev`, run a local TCP→wss bridge, and **export** `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in the process env (`.dev.vars` alone wasn't picked up).
- `wrangler deploy` from a proxied sandbox fails at asset upload (401: the proxy swaps the upload JWT). Deploy by pushing to `main`; other wrangler/API calls work with a proxy-injected token.
- Quote `.env` values: `&` in Neon URLs breaks `source .env`.
- Playwright: use the preinstalled browser (`executablePath: '/opt/pw-browsers/chromium'`) and `--trace off`. For ad-hoc ESM scripts outside the repo, load it via `createRequire('<repo>/package.json')`.
- Wait on conditions, not timeouts, in scripts (client-only components render after fetch). Many "failures" in the QA run were the script reading too early.

### CSS / UI
- Lightning CSS (Tailwind v4) dropped an unprefixed `backdrop-filter` in custom CSS. Use the Tailwind utility (`lg:backdrop-blur-[6px]`) in the component's `ui` classes.
- `position: sticky` does nothing if the sticky element's parent is exactly as tall as it. Give the wrapper `display: contents`.
- Check the header at 360 px: the wordmark collided with the icons until spacing was reduced.
- In-app forms that load data async must disable Save until loaded. Otherwise an empty form overwrites the record.

### Product / content
- **Every API needs a UI consumer.** Reviews had an API, moderation and display, but no way to write one. Audit `server/api` against the pages.
- Magic-link users have no name; fall back to the first name from the order address.
- Read every rendered email for copy. Generic templates produced "Hi Ọlá, Your order is now: Delivered."
- Check that thresholds make sense with real prices: every ring was over the free-delivery threshold, so the delivery fee never appeared.
- Don't send a brand's mail from another brand's verified domain; get a domain for this brand.

### Testing discipline
- e2e runs against the demo DB depleted stock and caused 409s later. Run tests on the test DB only, and reset before each run.
- Never print accessibility snapshots or screenshots of filled password fields; they leak secrets into logs.
- Use small read-only SQL helpers to assert DB side-effects (outbox rows, consent history, stock, audit rows) during UI tests.

### Performance
- Hero image: `loading="eager"` + `fetchpriority="high"` isn't enough when it's cross-origin on slow 4G. Add a `<link rel="preload" as="image" imagesrcset imagesizes>` and `preconnect` to the host (no `crossorigin` for plain `<img>` requests). The result was Lighthouse mobile 97/100/100/100, CLS 0.002, TBT 0 ms.
