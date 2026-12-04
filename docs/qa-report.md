# QA report

Date: 2026-12-04. Build served by `wrangler dev` (workerd), database Neon `ringler` (main branch); tests on `ringler_test`.

| Check | Result |
|---|---|
| `npm run lint` | Clean (0 warnings) |
| `npm run typecheck` | Clean |
| Unit + service tests (`npm test`) | 57/57 passed |
| API tests (`API_BASE_URL=… npm test`) | 19/19 passed |
| Playwright e2e, mobile (Pixel 7) + desktop | 10/10 passed (checkout via webhook, declined payment retry, fuzzy search, legal pages, no horizontal scroll) |
| Security probe (`scripts/security-probe.mjs`) | See `security-report.md` |
| `/` and `/rings` SSR | Products in server HTML (4 featured on home, 12 on /rings); no hydration mismatches |
| Initial JS (gzip, mobile, cold) | `/` ≈ 109 KB, `/rings` ≈ 119 KB (budget 170 KB); `/admin` ≈ 126–142 KB (client-only) |
| Nuxt UI `UApp` | Loaded only under `/admin` (`app/app.vue`) |
| Production build | ~34 s, Worker 2.5 MB; peak RAM ≈ 2.4 GB summed over all node processes (icons: server bundle dropped, 64 icons in the client bundle) |

## Notes

- Port 5432 is blocked in the cloud sandbox used for this run. Scripts and tests used `PG_TRANSPORT=neon-ws`, and `wrangler dev` reached Neon through `scripts/neon-ws-bridge.mjs`. Neither is used by the deployed Worker, which connects through Hyperdrive.
- Playwright here used the preinstalled Chromium (`PW_CHROMIUM=/opt/pw-browsers/chromium`).
