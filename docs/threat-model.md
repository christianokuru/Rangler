# Threat model — Ringler

Status: **Re-tested in Phase 8 (2026-12-04)**. Results and fixes: `docs/security-report.md`. T17 gained a fix: catalogue pages return 503 (never cached) when the API fails, instead of an empty cacheable page.

## Assets
1. **Money and goods:** order totals, discount codes, stock (especially the last unit of a ring), refunds.
2. **Customer personal data:** names, emails, phones, delivery addresses, order history, consent records.
3. **Accounts:** customer sessions; **admin accounts** (highest value: prices, stock, refunds, all customer data).
4. **Secrets:** `BETTER_AUTH_SECRET`, Paystack secret + webhook secret, Resend key, HMAC signing secrets, Neon URLs.
5. **Availability and reputation:** the store must keep selling; emails must not be abused to spam people (and cost us Resend credit).

## Attackers
- **Opportunistic visitor / bargain hunter:** tampers with requests to pay less or get free goods.
- **Bots:** credential stuffing, magic-link/email spam, inventory hoarding through fake checkouts, discount-code brute force, scraping.
- **Malicious customer:** tries to read or change other customers' orders, addresses or carts.
- **External attacker:** XSS/CSRF/injection, forged webhooks, account takeover, admin compromise.
- **Compromised admin or stolen admin session.**
- **Supply-chain:** malicious or vulnerable npm dependency.

## Threats and mitigations

| # | Threat | Mitigation | Verified by |
|---|---|---|---|
| T1 | **Price tampering** (client sends lower price/total/currency) | Server never accepts prices, totals, currency or shipping cost from the client; Zod schemas are `.strict()` (unknown keys rejected); one pricing module recalculates everything; `expectedTotalMinor` only triggers a "price changed" confirmation and is never used to charge | Unit tests on pricing; API test sending `price`, `total`, `amount` fields |
| T2 | **Stock race** (last unit bought twice) | Conditional `UPDATE … WHERE stock_available >= q` in the order transaction; `CHECK (stock_available >= 0)` as a backstop | Automated concurrent "last unit" test: two buyers, exactly one succeeds |
| T3 | **Inventory hoarding** via fake checkouts | Reservations expire after 30 min; checkout rate-limited per IP and per email; Turnstile on checkout; per-order quantity limit | Rate-limit test (small burst); task test |
| T4 | **Webhook spoofing / replay** | `Paystack-Signature` HMAC-SHA512 over `t.rawBody` with Web Crypto + constant-time compare; ±300 s timestamp window; unique `payment_events` key; server-side Verify Transaction call; amount/currency/reference must match the order | Tests: bad signature, old timestamp, duplicate event, amount mismatch |
| T5 | **Trusting the payment redirect** | Redirect never changes state; only the verified webhook marks `paid` | E2E: hit return URL without paying → order stays `pending_payment` |
| T6 | **Discount abuse** (brute force, parallel reuse, threshold games) | Rate limit + Turnstile on apply-code endpoint; atomic redemption counter; `discount_redemptions` uniqueness; re-validation at order time (expiry, limit, minimum subtotal after cart changes); discount capped so total ≥ 0 | Unit + concurrency tests |
| T7 | **Negative / zero / decimal / huge quantities** | Zod `int().min(1).max(perOrderLimit)`, DB `CHECK`, stock cap | API tests |
| T8 | **BOLA / IDOR** (other customers' orders, addresses, carts) | Every query scoped by `user_id` from the session, or by the guest's signed cart cookie / order access token; UUIDs and random order numbers; 404 (not 403) for resources the caller doesn't own | API tests with two customers |
| T9 | **Account takeover (customers)** | No passwords for customers; magic links single-use, 10-minute expiry, bound to the email; Google OAuth with state/PKCE (Better Auth); strict rate limits on sign-in/magic-link; same response whether or not the email exists | API tests (reuse, expiry, enumeration) |
| T10 | **Admin compromise** | Email + password (min 12 chars, breached-password check if available) **plus required TOTP 2FA**; admins created only by CLI seed; `requireAdmin` checks role + 2FA on **every** admin API route; short admin session (12 h); audit log on every admin write; admin pages `noindex` | API tests: guest/customer/admin-without-2FA all refused |
| T11 | **Mass assignment** (`role`, `status`, `paid`, `stock`) | Separate Zod input schemas per route with `.strict()`; services map validated fields explicitly; Better Auth `role` is not user-settable (admin plugin) | API tests |
| T12 | **Over-exposure** in responses | Response DTOs built explicitly (no `select *` returned raw); no password hashes, internal notes, cost data or other users' emails; production errors are generic (`{ code, message }`, no stack traces) | Response snapshot tests; Phase 8 review |
| T13 | **XSS** (stored via names, addresses, reviews, product text; reflected via search) | Vue escapes by default; **no `v-html`** on user/admin content (product description rendered from a tiny safe markdown subset to VNodes, not HTML); strict CSP with script hashes; email templates escape all interpolations | Payload tests with `<script>`, `<img onerror>`, `javascript:` |
| T14 | **CSRF** | `SameSite=Lax` cookies; Origin/`Sec-Fetch-Site` check on every state-changing request (allow-list = site URL + trusted origins); webhooks excluded (signature-verified instead); Better Auth's own origin checks enabled | Cross-origin request tests |
| T15 | **SQL injection** | Drizzle parameterised queries only; no string-built SQL; `sql` template tag with bound params where raw SQL is needed (search ranking) | Injection payloads on every input |
| T16 | **Clickjacking** | CSP `frame-ancestors 'none'` + `X-Frame-Options: DENY` | Header test |
| T17 | **Edge cache poisoning / personal data in cache** | Only anonymous catalogue routes are cached; cache keys from path + allow-listed, normalised params; personal routes `private, no-store`; personal data is fetched after hydration | Phase 8 cache tests |
| T18 | **Malicious uploads** (admin) | Allow-list JPEG/PNG/WebP/AVIF; **magic-byte check**; max 8 MB; random filename (`products/<uuid>.<ext>`); SVG and HTML refused; served from the image domain with the correct `Content-Type` and `nosniff`, never from the app origin as HTML | Upload tests (SVG with script, HTML renamed `.jpg`, `../` names, oversized) |
| T19 | **Bots / spam** on contact, magic link, checkout | Turnstile; DB-backed rate limits keyed by `cf-connecting-ip` and by email; per-email magic-link cooldown | Burst tests (20–50 requests) |
| T20 | **Email-cost abuse** (spamming magic links / contact form to random addresses) | Per-IP and per-recipient limits; Turnstile; daily send cap alert | Burst test |
| T21 | **Unsubscribe token forgery** | Token = `base64url(payload).HMAC-SHA256` with a dedicated secret; payload = `{ purpose: 'unsubscribe', sub: emailHash-lookup-id, iat }`; no email in plain text; constant-time verify; purpose-bound (can't be reused as a login or order token); the confirmation page reveals nothing about whether an address exists | Tamper/forge tests |
| T22 | **Order page access without token** | `/orders/<number>` requires the owner's session **or** `?t=` token (32 random bytes; only its SHA-256 hash stored) | API tests |
| T23 | **Open redirect** | `redirect`/`callbackURL` params restricted to same-origin relative paths; Better Auth `trustedOrigins` set per environment | Tests |
| T24 | **Session theft / fixation** | Better Auth sessions: `HttpOnly; Secure; SameSite=Lax`; new session token on sign-in; revoked on sign-out (DB delete); cookie cache max 5 min | Tests: token invalid after sign-out (within cache window caveat documented) |
| T25 | **Secrets leakage** | Secrets only in `wrangler secret`/`.dev.vars` (git-ignored); only `NUXT_PUBLIC_*` reaches the client; no source maps in production; bundle + `_payload.json` scanned for secrets in Phase 8 | grep of build output |
| T26 | **Security misconfiguration** | Headers: CSP (hash-based), HSTS (1 year, includeSubDomains), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, mic, geolocation, payment off), COOP `same-origin`; no CORS on API (same-origin only); no dev routes in production | Header tests |
| T27 | **Dependency vulnerabilities** | Lockfile; `npm audit` gate (no high/critical); minimal dependencies; install scripts allow-listed (npm `allowScripts`: only esbuild, workerd) | CI |
| T28 | **SSRF** | No feature fetches user-supplied URLs (uploads are direct bytes; Paystack/Resend/Google URLs are constants). Confirmed in Phase 8 | Route review |
| T29 | **Database / Hyperdrive outage → half-written state** | All multi-step writes in one transaction; friendly 503 page; cart kept; idempotency keys make retries safe | Fault-injection test (DB client throws mid-transaction) |
| T30 | **Refund/cancel abuse by customers** | No customer refund/cancel endpoints; status changes are admin-only (or system via webhook/jobs) with a state-machine guard | API tests |
