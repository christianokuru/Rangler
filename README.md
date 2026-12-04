# Ringler

Lab-grown diamond ring store for Lagos. Nuxt 4 on Cloudflare Workers, Neon Postgres via Hyperdrive, Drizzle, Better Auth, R2, KV, Resend and Paystack (test mode).

Design: editorial luxury (Cormorant Garamond + Jost, ivory and gold). See `docs/design-system.md`.
Architecture, data model, threat model and privacy notes are in `docs/`.

## Local setup

Requirements: Node 22.22+ / 24.15+ / 26, Docker.

```bash
npm install
docker run -d --name ringler-pg -e POSTGRES_USER=ringler -e POSTGRES_PASSWORD=ringler -e POSTGRES_DB=ringler -p 127.0.0.1:5434:5432 postgres:17-alpine
docker exec ringler-pg psql -U ringler -c "create database ringler_test;"
```

Create `.env` (used by drizzle-kit, scripts and tests):

```
DATABASE_URL=postgres://ringler:ringler@localhost:5434/ringler
TEST_DATABASE_URL=postgres://ringler:ringler@localhost:5434/ringler_test
SEED_ADMIN_EMAIL=admin@ringler.test
SEED_ADMIN_PASSWORD=<at least 12 characters>
```

Create `.dev.vars` (used by the Worker in `nuxt dev` / `wrangler dev`) from `.dev.vars.example`. For local work you only need the four secrets (generate each with `openssl rand -base64 36`), `PAYMENTS_MODE=mock` and `DEV_MAILBOX=1`.

```bash
npm run db:migrate
DATABASE_URL=postgres://ringler:ringler@localhost:5434/ringler_test npm run db:migrate
npm run db:seed        # 14 rings, 4 discount codes, the local test admin
npm run dev            # http://localhost:3100
```

- Emails in development: http://localhost:3100/dev/mailbox
- Payments in development: the demo payment page (no money moves). Set `PAYSTACK_SECRET_KEY=sk_test_…` and `PAYSTACK_WEBHOOK_SECRET` to use Paystack test mode instead.
- Admin: http://localhost:3100/admin. The first sign-in asks you to set up two-factor authentication.
- Run a scheduled task by hand in dev: `curl http://localhost:3100/_nitro/tasks/orders:release-reservations`

## Checks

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
