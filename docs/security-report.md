# Security report (Phase 8 attack pass)

Date: 2026-12-04. Target: our own build only, served by `wrangler dev` (workerd) on 127.0.0.1:3100 against the Neon `ringler` database. No third-party systems, no load or DoS testing. Re-run with `node scripts/security-probe.mjs`.

## Results

| # | Attack | Result |
|---|---|---|
| 1 | Admin API without a session (9 routes, all verbs) | 401 on every route |
| 2 | Account API without a session (me, orders, export, addresses, delete) | 401 |
| 3 | Forged Better Auth session cookie + `x-user-role: admin` header | 401 |
| 4 | Price injection on add-to-cart (`priceKobo`, `unitPriceKobo` in body) | Ignored: line priced from the database |
| 5 | Mass assignment on checkout (client-sent total) | Rejected (API test) |
| 6 | Tampered signed cart cookie | Treated as a new, empty cart; no 500 |
| 7 | Quantity 1e9, negative, zero, decimal | 400 |
| 8 | Search: SQL metacharacters, `%_%`, backslash, `<script>`, 5,000-char query | 200 with safe results or 400; nothing reflected unescaped |
| 9 | List endpoint: `limit=100000`, `sort=__proto__` | 400 |
| 10 | Discount-code guessing (40 tries) | 429 (rate limited) |
| 11 | Magic-link flooding | 429 (rate limited) |
| 12 | Magic-link with foreign `callbackURL` | Blocked by Better Auth `trustedOrigins` (rate limiter answered first in the probe) |
| 13 | Cross-site POST (CSRF) | 403 `BAD_ORIGIN` (API test) |
| 14 | Webhook unsigned / bad signature / stale | Rejected (API test) |
| 15 | Order lookup without token (IDOR) | 404 (API test) |
| 16 | Forged unsubscribe token | Rejected, no information leaked (API test) |
| 17 | Image route path traversal (`..%2f`, `%2e%2e`) | 404 |
| 18 | Fetching `.dev.vars`, `.env`, `wrangler.json` | 404 |
| 19 | Invalid JSON / errors | 400, no stack traces or internals |
| 20 | `X-HTTP-Method-Override` | Ignored |
| 21 | Security headers | Hash-based CSP on HTML, `default-src 'none'` on API, nosniff, `X-Frame-Options: DENY`, COOP, Referrer-Policy, Permissions-Policy; HSTS on https |

## Fixed in this pass

- **`x-powered-by: Nuxt`** was sent on HTML pages (framework fingerprinting). Now stripped in `server/plugins/security-headers.ts`.
- **Error page cached by SWR**: if the database failed, catalogue pages rendered an empty 200 page that the edge cache would keep for 5 minutes. Catalogue pages now return 503 on an API 5xx, which is never cached (`app/pages/index.vue`, `rings/[[category]].vue`, `ring/[slug].vue`). A missing ring still returns 404.
- **Dependency: `tar` (high, build-time only via `@vercel/nft`)**: pinned to 8.1.2 with an npm `overrides` entry.

## Accepted / open

- 17 moderate advisories remain, all in dev/build tooling (drizzle-kit's bundled esbuild dev server, `@vue/test-utils` → js-beautify/minimatch, nuxt → archiver/readdir-glob). None ship in the Worker. Fixes need major downgrades; revisit when upstream releases.
- Rate limits are per-IP in Postgres; a distributed attacker can spread guesses. Acceptable for a demo; Turnstile is wired for production forms.
- Payments run in `PAYMENTS_MODE=mock` on the demo deployment: no money moves. Paystack stays in test mode only.
