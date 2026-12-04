# Ringler: working rules

- The owner supervises; Claude decides and executes. After changes pass lint, typecheck and the relevant tests, commit and push to `main` without asking (Workers Builds deploys `main` to https://ringler.okuruchristian.workers.dev), then verify the live site and report what was done.
- Concept demo, not a client site: Neon main branch only (`ringler`, tests on `ringler_test`). Payments stay in mock/test mode; never enter real payment keys.
- API and e2e tests make real orders: run them only against a worker pointed at `ringler_test` (set the local Hyperdrive string to `/ringler_test`), never the demo DB. `npm run db:reset -- "$TEST_DATABASE_URL"` before a run; `npm run db:reset` restores the demo shop.
- One heavy job at a time (build, wrangler dev, typecheck, Playwright). Never raise `--max-old-space-size`.
- Never commit `.env` / `.dev.vars` or paste secrets in chat.
- Cloud sandbox notes: port 5432 is blocked, so use `PG_TRANSPORT=neon-ws` for scripts/tests and `scripts/neon-ws-bridge.mjs` for `wrangler dev`. `wrangler deploy` from the sandbox fails on asset upload (the proxy replaces the upload JWT), so deploy by pushing to `main`; other wrangler commands work with `CLOUDFLARE_API_TOKEN=proxy-injected`.
