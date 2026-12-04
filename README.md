# Ringler

Lab-grown diamond ring store for Lagos. Nuxt 4 on Cloudflare Workers, Neon Postgres via Hyperdrive, Drizzle, Better Auth, R2, KV, Resend and Paystack (test mode).

Design: editorial luxury (Cormorant Garamond + Jost, ivory and gold). See `docs/design-system.md`.
Architecture, data model, threat model and privacy notes are in `docs/`.

## Local setup

Requirements: Node 22.22+ / 24.15+ / 26. Database: Neon project `ringler` (AWS eu-west-2), **main branch only** (concept demo). It holds two databases: `ringler` (the app) and `ringler_test` (tests wipe it; they refuse any database whose name doesn't end in `_test`).

```bash
npm install
```

Create `.env` (scripts and tests) and `.dev.vars` (the Worker in `nuxt dev` / `wrangler dev`) from `.dev.vars.example`. Use Neon's **direct** (non-pooler) URL:

```
DATABASE_URL=postgres://…@ep-….eu-west-2.aws.neon.tech/ringler?sslmode=require
TEST_DATABASE_URL=postgres://…@ep-….eu-west-2.aws.neon.tech/ringler_test?sslmode=require
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=<same as DATABASE_URL>
SEED_ADMIN_EMAIL=admin@ringler.test
SEED_ADMIN_PASSWORD=<at least 12 characters>
```

For local work `.dev.vars` also needs the four secrets (generate each with `openssl rand -base64 32`), `PAYMENTS_MODE=mock` and `DEV_MAILBOX=1`.

```bash
npm run db:migrate:node                              # main database
npm run db:migrate:node -- "$TEST_DATABASE_URL"      # test database
npm run db:seed        # 14 rings, 4 discount codes, the local test admin
npm run dev            # http://localhost:3100
```

If outbound port 5432 is blocked (some cloud sandboxes), add `PG_TRANSPORT=neon-ws` to `.env`: scripts and tests then reach Neon over WebSockets on port 443 (honours `HTTPS_PROXY`). The Worker itself always uses Hyperdrive.

- Emails in development: http://localhost:3100/dev/mailbox
- Payments in development: the demo payment page (no money moves). Set `PAYSTACK_SECRET_KEY=sk_test_…` and `PAYSTACK_WEBHOOK_SECRET` to use Paystack test mode instead.
- Admin: http://localhost:3100/admin. The first sign-in asks you to set up two-factor authentication.
- Run a scheduled task by hand in dev: `curl http://localhost:3100/_nitro/tasks/orders:release-reservations`

## Checks

API and e2e tests place real (mock-paid) orders. Point the local Worker at `ringler_test` for them, never at the demo database, and reset it first: `npm run db:reset -- "$TEST_DATABASE_URL"`. `npm run db:reset` wipes and re-seeds the demo database.

```bash
npm run lint
npm run typecheck
npm test                                   # unit + service tests (uses TEST_DATABASE_URL)
API_BASE_URL=http://localhost:3100 npm test   # API tests against a running server
npm run test:e2e                           # Playwright
npm audit --omit=dev
```

## Environment variables

| Name | Where | Purpose |
|---|---|---|
| `HYPERDRIVE` binding | wrangler.jsonc | Neon (pooled through Hyperdrive) |
| `R2` binding | wrangler.jsonc | Uploaded product images |
| `KV` binding | wrangler.jsonc | Edge cache for catalogue pages (never sessions) |
| `BETTER_AUTH_SECRET`, `CART_COOKIE_SECRET`, `UNSUBSCRIBE_TOKEN_SECRET`, `ORDER_TOKEN_SECRET` | secret | Signing keys, 32+ random characters each |
| `BETTER_AUTH_URL`, `NUXT_PUBLIC_SITE_URL` | var | The site's public URL |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET` | secret | Paystack **test** keys (live keys are refused) |
| `PAYMENTS_MODE` | var | `mock` (demo page) or `paystack` |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_MARKETING_FROM` | secret / var | Email |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NUXT_PUBLIC_GOOGLE_ENABLED` | secret / var | Optional Google sign-in |
| `TURNSTILE_SECRET_KEY`, `NUXT_PUBLIC_TURNSTILE_SITE_KEY` | secret / var | Optional bot check on magic-link sign-in |

## Migrations

Schema lives in `server/db/schema`. After a change: `npm run db:generate`, review the SQL in `server/db/migrations`, then `npm run db:migrate` with `DATABASE_URL` set to the **direct** (non-pooled) Neon URL of the target branch. Never run migrations through Hyperdrive.

## Deploy

See `docs/setup-checklist.md` for the one-time Cloudflare/Neon setup, then:

```bash
npm run build && npx wrangler deploy
```

Admin accounts are created only from the CLI:

```bash
DATABASE_URL=<direct Neon URL> npm run admin:create -- owner@example.com "Owner Name"
```

### Rollback

`npx wrangler deployments list` then `npx wrangler rollback <deployment-id>`. Migrations are additive; if one must be undone, restore the Neon branch to a point in time before it (Neon console → Branches → Restore).
