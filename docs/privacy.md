# Privacy record — Ringler

Status: **Phase 0 draft — DRAFT, needs review by a qualified lawyer** · Last updated 2026-12-04

## Laws that apply (proposed; confirm in open questions)
- **Nigeria Data Protection Act 2023 (NDPA)** and the **NDPC General Application and Implementation Directive (GAID) 2025**: lawful basis, consent, data-subject rights, retention limits, breach notification to the NDPC within 72 hours, safeguards for transfers outside Nigeria.
- **Federal Competition and Consumer Protection Act 2018 (FCCPA)**: honest pricing, no misleading claims, clear returns and refund terms.
- **Nigerian tax law:** order and invoice records kept for at least 6 years.
- If the store later sells to the EU/UK, GDPR/ePrivacy would also apply. Not planned now.

## What we collect, why, where, how long

| Data | Why (lawful basis) | Stored in | Retention |
|---|---|---|---|
| Email, phone, name, delivery address (orders) | Fulfil the order and contact the customer about it (contract) | Neon Postgres | **6 years** (tax/accounting). On account deletion, orders are **anonymised** (name/phone/address/email replaced) while amounts, items and dates are kept |
| Account: email, name, Google profile name/avatar URL | Sign-in, order history (contract) | Neon (Better Auth tables) | Until deletion is requested. Deleted (or anonymised) within 30 days of the request |
| Saved addresses | Faster checkout (contract, user choice) | Neon | Until removed by the user or account deletion |
| Session records (IP, user agent) | Security, rate limiting (legitimate interest) | Neon | Expired sessions deleted daily (sessions last 7 days, admins 12 h) |
| Rate-limit counters (keyed by IP) | Abuse prevention (legitimate interest) | Neon | 24 hours |
| Cart (items, optional email) | Keep the cart across visits (contract / pre-contract) | Neon | Guest carts 30 days after last activity; account carts 90 days idle |
| Marketing consent records (email, granted/withdrawn, source, timestamp) | Proof of consent (legal obligation) | Neon `consents` | For the life of the relationship + 6 years after withdrawal (proof) |
| Marketing emails (incl. abandoned cart) | Consent only, opt-in, unticked by default | Resend (processor) + Neon outbox | Outbox rows 30 days after sending |
| Transactional emails (order confirmation, shipping, magic link) | Contract | Resend + Neon outbox | Outbox rows 30 days after sending; Resend's own log retention applies |
| Payment details | Payment (contract) | **Paystack only.** Card data never touches our servers. We keep the Paystack reference, amount, status, last-4/brand if Paystack returns it | Payment events: 6 years (amounts/status); raw webhook payload trimmed of PII and deleted after 90 days |
| Funnel analytics events (no IP, no cookies, no user ID) | Improve the store (**consent**) | Neon `analytics_events` | 13 months |
| Cookie consent choice | Remember the choice (legal obligation) | Browser cookie `rg_consent` (12 months) | 12 months, then the banner asks again |
| Admin audit log | Security and accountability (legitimate interest) | Neon | 2 years |
| Data-subject requests | Legal obligation | Neon `data_requests` | 6 years |
| Server logs (Workers observability) | Debugging, security | Cloudflare | Cloudflare default (days). No request bodies logged |
| Product images | Catalogue | Cloudflare R2 | Until the product is deleted |

**Not collected:** date of birth, gender, ring-wearer details, ID documents. Ring size is product data (part of the variant), not personal data stored on a profile.

## Processors and transfers
| Processor | Purpose | Location |
|---|---|---|
| Cloudflare (Workers, KV, R2, Hyperdrive, Turnstile) | Hosting, cache, images, bot protection | Global edge |
| Neon | Database | AWS region chosen at setup (proposed **eu-west-2 London**, nearest to Lagos) — outside Nigeria, so an NDPA cross-border transfer safeguard (contractual clauses/DPA) is needed |
| Paystack | Payments | Nigeria |
| Resend | Email | USA — transfer safeguard needed |
| Google | Optional sign-in | Global |

## Cookies
| Cookie | Type | Purpose | Lifetime |
|---|---|---|---|
| `rg_cart` | Essential | Guest cart (signed ID only) | 30 days |
| `better-auth.session_token` (+ cache cookie) | Essential | Sign-in session | 7 days (admin 12 h) |
| `rg_consent` | Essential | Stores cookie choices | 12 months |
| `rg_ship_state` | Functional (essential to show delivery cost) | Remembers the delivery state picked on the product page | 30 days |
Analytics is cookie-less and runs **only after opt-in**. No marketing/advertising cookies.

## Consent rules (implemented in code)
- Cookie banner: essential only by default; **Reject all** is as easy as **Accept all** (same size, same style, same step); choices can be changed from the footer ("Cookie settings").
- Marketing email: separate opt-in checkbox, unticked, at checkout / sign-up / account. Recorded in `consents` with timestamp and source.
- **Every** marketing send goes through `canSendMarketing(email)`, checked again at send time in the outbox worker.
- Unsubscribe: footer link + `List-Unsubscribe` / `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058) on every marketing email; signed single-purpose token; no sign-in; immediate effect; resubscribe button; account toggle works both ways. Transactional emails continue.

## Data-subject rights (NDPA)
- **Access / portability:** Account → Privacy → "Download my data" (JSON export of profile, addresses, orders, consents).
- **Deletion:** Account → Privacy → "Delete my account": sessions revoked, addresses and carts deleted, consents marked withdrawn, orders anonymised (kept for tax). Confirmation email sent.
- **Rectification:** edit name/addresses in the account.
- **Requests by email:** to the privacy contact (placeholder until provided). Process: verify the requester controls the email (magic-link challenge), log in `data_requests`, complete within **30 days**, reply with the export or confirmation.
- **Breach:** assess within 24 h; notify NDPC within 72 h where required; notify affected customers without undue delay.

## Retention enforcement
The daily `privacy:retention-cleanup` task applies the periods above and logs counts of what it deleted. Never row contents.
