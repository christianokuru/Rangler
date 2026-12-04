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

## Full functional pass (4 Dec 2026)

Customer and admin journeys were walked end to end. Read-only checks ran on the live site. Anything that creates orders or changes data ran on the same production build pointed at `ringler_test`, as the working rules require.

### Bugs found and fixed

| # | Problem | Fix |
|---|---|---|
| 1 | **Hyperdrive query caching was on.** Reads were up to 60 s stale: bag quantity changes looked ignored, and stock, orders and admin edits could show old values. | Caching disabled on `ringler-db`; the setup checklist now creates it with `--caching-disabled`. |
| 2 | **No cron triggers were deployed.** Unpaid orders never expired, their stock was never released, and the email outbox (including abandoned-cart emails) never ran. | Added `triggers.crons` to `wrangler.jsonc`, matching `nitro.scheduledTasks`. |
| 3 | **Customers had no way to write a review.** The API and moderation existed, but no form sent a review. | A review form on the order page for the signed-in owner of a delivered order, one per ring. The "Delivered" email now links to it. Author name falls back to the first name on the order. |
| 4 | **Admin product edit could wipe a product.** The form showed empty until the product loaded, and Save was clickable meanwhile. | Data loads in parallel; Save stays disabled until it arrives. |
| 5 | **Not a PWA.** No manifest, icons or service worker. | Manifest and icons (including maskable), a service worker with an offline page, a cache for hashed assets and product photos, and Apple meta tags. Pages and API responses are never cached. |
| 6 | Email copy: "Hi Ọlá, Good news…", "Your order is now: Delivered.", and refund reasons appended with no label. | Each status has its own wording; the rider note is labelled; the refund reason is labelled. |
| 7 | Accessibility: admin pages had no `main` landmark, admin sign-in had no `h1`, filters had no labels, and variant Save, price and stock fields had no names. Account tabs were lower-case. | Fixed. |
| 8 | `/dev/mailbox` showed an empty shell in production. | Returns a 404 when the API refuses. |

### Verified working

- **Browsing**:
  - Every public page loads with no JS errors and no horizontal scroll; 404s are correct.
  - Sort (both directions), filters, live search panel, misspellings and the empty-search state work.
  - Mobile menu works; the cookie banner sends no analytics without consent.
- **Product**: carat and metal change the price; the size is required; sold-out sizes are disabled; inactive variants are hidden.
- **Bag**: add, quantity, remove; drawer closes on Esc and on overlay click; the header count updates; the desktop blur is applied.
- **Discounts**:
  - Unknown, expired and below-minimum codes are refused with clear messages; codes are case-insensitive.
  - A code turned off by the admin drops out of the bag with a message.
- **Checkout**:
  - Validation errors are shown; the email is prefilled when signed in; addresses are saved and can be removed.
  - Plain-packaging option works; VAT is correct on a discounted order.
- **Demo payment**:
  - Successful payment leads to the thank-you page; the token is removed from the URL; the order can't be opened from another browser; the bag empties.
  - A declined payment can be retried, then paid.
- **Abandoned cart**:
  - After 30 minutes the order is cancelled and its stock released.
  - The promotional email goes only to the customer who opted in; it's cancelled at send time for the one who didn't.
  - Unsubscribe (link and RFC 8058 one-click) withdraws consent; resubscribing is offered.
- **Account**:
  - Magic-link sign-in works; guest orders are linked to the account.
  - The marketing toggle persists; the JSON export contains no secrets.
  - Account deletion removes the user, anonymises orders and ends the session.
- **Admin**:
  - Wrong password is refused, and the rate limit kicks in.
  - 2FA enrolment works (setup key, backup codes, TOTP).
  - Dashboard; orders through ready, out for delivery (with note) and delivered; partial refund; cancel with restock.
  - Product create, variants (duplicate SKU refused), image upload (non-images refused), publish, inline price and stock edits, edit-conflict protection, image delete, product delete.
  - Review moderation goes live on the product page.
  - Discount create (bad format and duplicates refused) and on/off; the audit log records every admin action.
  - A customer session is refused on every admin route.
- **Emails**: confirmation, out for delivery, delivered, refund, abandoned cart and magic link were all rendered and reviewed.

### Still open (needs the owner)

- **Resend API key and a verified sending domain.** Until then, live emails are queued and retried, then marked failed. Every email works locally through the dev mailbox.
- **Paystack keys.** Payments stay in mock mode.
- The WhatsApp number and `hello@ringler.example` are placeholders.
- Every ring costs more than the ₦250,000 free-delivery threshold, so the "from ₦3,000" delivery fee never appears.
