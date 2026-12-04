# Setup checklist — what I need from you before the autonomous build

Everything here is **test mode / non-production**. I will never ask you to paste a secret into chat. You set each value yourself in your terminal.

## 1. Accounts (free tiers work unless noted)

| # | Account | What to create | Needed for |
|---|---|---|---|
| A1 | **Cloudflare** (Workers **Paid** plan, $5/mo) | Log in once with `npx wrangler login` | Deploy, Hyperdrive, KV, R2, Cron, larger CPU limits |
| A2 | **Neon** | Project `ringler`, region **AWS eu-west-2 (London)** (or your choice). **Main branch only** (demo). Databases `ringler` and `ringler_test` (done) | Database |
| A3 | **Paystack** | Business account in **test mode**. Get the test secret key (`sk_test_…`), public key (`pk_test_…`) and generate a **webhook signing secret** (`whsec_…`) under Developers → API configuration | Payments |
| A4 | **Resend** | Account + API key. To email any address, verify a sending domain; without one, Resend only delivers to your own account email (enough for testing) | Email |
| A5 | **Google Cloud** | OAuth 2.0 Client (Web). Authorised redirect URIs: `http://localhost:3100/api/auth/callback/google` and `https://<preview-or-prod-domain>/api/auth/callback/google` | Customer Google sign-in |
| A6 | **Domain on Cloudflare** *(optional but recommended)* | A domain/zone in your Cloudflare account, e.g. `ringler.example` | Custom domain, R2 image domain + Image Transformations (AVIF/WebP), Resend sending domain |

## 2. Cloudflare resources (run these, then paste the **IDs** — not secrets — into `wrangler.jsonc`, or tell me and I'll do it)

```bash
npx wrangler login
```
```bash
npx wrangler kv namespace create ringler-cache
```
```bash
npx wrangler r2 bucket create ringler-images
```
```bash
npx wrangler hyperdrive create ringler-db --caching-disabled --connection-string="<NEON main branch DIRECT url>"
# Caching must stay OFF: otherwise Hyperdrive serves SELECTs up to 60 s stale (bags, stock, orders, admin edits).
```
If you have a domain (A6): in the dashboard, R2 → `ringler-images` → Settings → **Custom Domains** → add `img.<your-domain>`, and enable **Images → Transformations** for the zone.

## 3. Local secrets — `.env` and `.dev.vars`

Copy the template, then fill in the values (`nuxt dev` reads `.env`; `wrangler dev` reads `.dev.vars`; both are git-ignored):

```bash
cp .dev.vars.example .env && cp .dev.vars.example .dev.vars
```

| Variable | Value |
|---|---|
| `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` | Neon **dev** branch connection string |
| `DATABASE_URL` | Neon **dev** branch direct connection string (migrations/seed) |
| `BETTER_AUTH_SECRET` | output of `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `http://localhost:3100` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from A5 |
| `PAYSTACK_SECRET_KEY` | `sk_test_…` |
| `NUXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | `pk_test_…` |
| `PAYSTACK_WEBHOOK_SECRET` | `whsec_…` |
| `RESEND_API_KEY` | `re_…` |
| `EMAIL_FROM`, `EMAIL_MARKETING_FROM` | e.g. `Ringler <orders@your-domain>` (or `onboarding@resend.dev` without a domain) |
| `CART_COOKIE_SECRET`, `UNSUBSCRIBE_TOKEN_SECRET`, `ORDER_TOKEN_SECRET` | three separate `openssl rand -base64 32` values |
| `NUXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare's published **test** keys are fine locally |

> I'll use port **3100** locally, because something else on your machine is already serving port 3000.

## 4. Production / preview secrets (run each; wrangler prompts for the value)

```bash
npx wrangler secret put BETTER_AUTH_SECRET
```
```bash
npx wrangler secret put GOOGLE_CLIENT_SECRET
```
```bash
npx wrangler secret put PAYSTACK_SECRET_KEY
```
```bash
npx wrangler secret put PAYSTACK_WEBHOOK_SECRET
```
```bash
npx wrangler secret put RESEND_API_KEY
```
```bash
npx wrangler secret put CART_COOKIE_SECRET
```
```bash
npx wrangler secret put UNSUBSCRIBE_TOKEN_SECRET
```
```bash
npx wrangler secret put ORDER_TOKEN_SECRET
```
```bash
npx wrangler secret put TURNSTILE_SECRET_KEY
```
Non-secret values (`BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `NUXT_PUBLIC_*`, `EMAIL_FROM`) go in `wrangler.jsonc` `vars`, and I will set them.

## 5. Paystack webhook
After the first deploy, set the **test** webhook URL in the Paystack dashboard to:
`https://<your-worker>.workers.dev/api/webhooks/paystack` (or your domain).
Local development uses signed test fixtures, so no tunnel is needed.

## 6. Admin account
After migrations, you create the first admin yourself (the password never passes through me):
```bash
npm run admin:create -- --email you@example.com
```
It prompts for a password, and 2FA setup is forced on first sign-in.

## 7. Data exports
Not applicable (NEW store).

## What happens if something is missing
I continue with local mocks (dev mailbox instead of Resend, signed webhook fixtures instead of real Paystack calls, local KV/R2 simulators) and list the missing item as a blocker in the final report. **Live keys, real customer data, production DNS and real customer email are never touched without you.**
