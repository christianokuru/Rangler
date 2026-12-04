# Data model — Ringler

Status: **Phase 0 draft, awaiting approval** · Postgres (Neon) via Drizzle ORM

## Conventions
- **IDs:** `uuid` (v4, `gen_random_uuid()`) for every commerce table. Better Auth tables use its own text IDs. No sequential IDs are ever exposed in URLs.
- **Public order reference:** `orders.number` = `RG-` + 8 random Crockford base32 characters (e.g. `RG-7K3P9QX2`). Not guessable, not sequential. A guest can only see an order with its access token (see `orders.access_token_hash`).
- **Money:** integer minor units (kobo; ₦1 = 100 kobo) + `currency char(3)` (always `NGN` for now, ready for a second currency). Columns are `bigint` (Drizzle `mode: 'number'`, safe to 2⁵³) because a Postgres `integer` tops out at ₦21.4 million, which a high-end engagement ring order could exceed. Prices **include VAT** (proposed default, see open questions).
- **Time:** `timestamptz`, stored in UTC; displayed in `Africa/Lagos`.
- **Soft delete:** `deleted_at timestamptz` on `products` and `product_variants` (order history must never break).
- **Optimistic locking:** `version integer` on `products`, `product_variants`, `discount_codes`, `categories`. Updates use `WHERE id = $id AND version = $expected`; zero rows → `409 CONFLICT_STALE_VERSION`.
- **Indexes:** every foreign key, every filter and sort column, plus the partial indexes listed below. Checked with `EXPLAIN` in Phase 6.
- **Text limits:** every text column has a Zod max length and a DB `CHECK (char_length(...) <= n)`, so very long input cannot reach storage.

## Enums
- `product_status`: `draft | active | archived`
- `order_status`: `pending_payment | paid | fulfilled | shipped | delivered | cancelled | refunded | partially_refunded | payment_review`
- `reservation_status`: `active | converted | released`
- `discount_type`: `percent | fixed`
- `consent_type`: `marketing_email | cookies_analytics`
- `consent_source`: `checkout | signup | account | unsubscribe_link | email_client | cookie_banner | admin`
- `email_kind`: `transactional | marketing`
- `email_status`: `queued | sending | sent | failed | suppressed`
- `actor_type`: `system | customer | admin | webhook`

## Tables

### Auth (Better Auth, Drizzle adapter, `provider: 'pg'`)
Generated with the Better Auth CLI so the columns match the installed version, then committed.
- `user` — id, name, email (unique), email_verified, image, role (`customer` | `admin`, admin plugin), banned, ban_reason, ban_expires, two_factor_enabled, created_at, updated_at, **deleted_at** (our addition, for anonymised accounts).
- `session` — id, token (unique), user_id → user, expires_at, ip_address, user_agent, impersonated_by. **Stored in Postgres** with `session.cookieCache` (5 min). KV is never used as `secondaryStorage`.
- `account` — OAuth (Google) and credential (admin password hash) accounts.
- `verification` — magic-link tokens (single use, 10 min expiry).
- `two_factor` — TOTP secret (encrypted by Better Auth) + backup codes, admins only.
- `rate_limit` — key, count, last_request. Better Auth's rate limiter uses **database** storage, because in-memory counters don't work on stateless, multi-isolate Workers.

### Catalogue
**`categories`** — id, slug (unique), name, description, image_key, sort_order, is_published, version, created_at, updated_at.
Seed: Engagement rings, Wedding bands, Couple sets, Promise rings, Eternity rings.

**`products`** — id, slug (unique), name, description (plain text/limited markdown, escaped on render), category_id → categories, status, materials_note, care_note, `search_vector tsvector` (generated from name + description + category), is_featured, version, deleted_at, created_at, updated_at.
Indexes: `(status, category_id, created_at DESC, id)` partial `WHERE deleted_at IS NULL` (category listing + cursor), GIN on `search_vector`, GIN `pg_trgm` on `name` (misspellings).

**`product_variants`** — id, product_id → products, sku (unique), metal (`yellow_gold_18k`, `white_gold_18k`, `rose_gold_18k`, `platinum`, `sterling_silver`), ring_size (e.g. `N`/`US 7`; nullable for adjustable rings), price_minor (`CHECK > 0`), currency, `stock_available` (`CHECK >= 0`) = units free to sell, `stock_reserved` (`CHECK >= 0`) = units held by pending orders, per_order_limit (default 5), is_active, version, deleted_at, created_at, updated_at.
Indexes: `(product_id)` partial active, `(price_minor)` for price filter/sort, `(metal)`, `(ring_size)`.
*Why two stock columns:* the checkout does a single conditional `UPDATE … SET stock_available = stock_available - q, stock_reserved = stock_reserved + q WHERE stock_available >= q`, which is atomic and race-safe without long locks. Paying moves units out of `stock_reserved`; expiry moves them back to `stock_available`. Admins see both.

**`product_images`** — id, product_id, variant_metal (nullable: images can belong to a metal colour), r2_key (random), alt (required), width, height, sort_order, created_at. Index `(product_id, sort_order)`.

**`reviews`** — id, product_id, user_id (nullable after anonymisation), order_item_id (verified purchase), rating (1–5 check), title, body, status (`pending | published | rejected`), created_at. Index `(product_id, status, created_at DESC)`. Ready to fill even if empty at launch. Only shown once published, and stars are calculated from published reviews only. *(Addition to the baseline: the spec asks for a real reviews section.)*

### Cart
**`carts`** — id, user_id (nullable, unique where status=`active`), status (`active | merged | converted | abandoned`), email (nullable; captured at checkout step 1, used for abandoned-cart email only with consent), discount_code_id (nullable), abandoned_email_sent_at, created_at, updated_at, expires_at.
Indexes: `(user_id) WHERE status='active'`, `(status, updated_at)` for the abandoned-cart and retention jobs.

**`cart_items`** — id, cart_id → carts (cascade), variant_id → product_variants, quantity (`CHECK quantity BETWEEN 1 AND 99`), price_seen_minor (price when added or last acknowledged, to detect changes), created_at, updated_at. `UNIQUE (cart_id, variant_id)`.

### Customers
**`addresses`** — id, user_id → user (cascade), full_name, phone (E.164, validated for Nigerian numbers but accepts international), line1, line2, city, state (one of 36 states + FCT), postal_code (optional — rarely used in Nigeria), country (`NG`), delivery_notes, is_default, created_at, updated_at.

### Orders
**`orders`** — id, number (unique), user_id (nullable; set when a guest later verifies the same email), email, phone, status, currency, subtotal_minor, discount_minor, shipping_minor, vat_included_minor (informational), total_minor (`CHECK total_minor >= 0`), shipping_rate_id, shipping_address (jsonb snapshot, Zod-validated), discount_code (text snapshot), idempotency_key (unique), access_token_hash (SHA-256 of the random token in the customer's links), payment_reference (unique, current Paystack reference), reservation_expires_at, marketing_opt_in (bool, also logged in `consents`), placed_at, paid_at, cancelled_at, anonymised_at, version, created_at, updated_at.
Indexes: `(user_id, created_at DESC, id)` (account order history, cursor), `(email)`, `(status, created_at DESC, id)` (admin list, cursor), `(status, reservation_expires_at) WHERE status='pending_payment'` (release job).

**`order_items`** — id, order_id (cascade), variant_id (nullable, `ON DELETE SET NULL`), product_id (nullable), product_name, variant_label, sku, image_key, unit_price_minor, quantity, line_total_minor, refunded_quantity. Snapshots mean history survives product deletion.

**`order_events`** — id, order_id, from_status, to_status, actor_type, actor_id (nullable), note, created_at. Index `(order_id, created_at)`. Every status change writes one row.

**`stock_reservations`** — id, order_id, variant_id, quantity, status, expires_at, created_at, released_at. Index `(status, expires_at)`.

**`refunds`** — id, order_id, amount_minor, reason, items (jsonb: variant + qty to restock), restock (bool), provider_refund_id, status (`pending | processed | failed`), created_by (admin id or `system`), created_at. *(Addition: needed for partial/full refunds and the "paid after expiry" auto-refund.)*

### Payments
**`payment_events`** — id, provider (`paystack`), event_key (unique with provider: `event + ':' + data.id`), event_type, reference, amount_minor, currency, status, order_id (nullable), signature_kid, received_at, processed_at, outcome, payload (jsonb, trimmed of customer PII, dropped after 90 days). Unique index gives idempotent processing.

### Shipping
**`shipping_rates`** — id, name (e.g. "Lagos"), states (text[] of state codes), price_minor, eta_min_days, eta_max_days, is_active, sort_order. *(Addition: "flat rate per region" needs a source of truth that admin can change without a deploy.)*
Store-wide setting `free_shipping_threshold_minor` lives in `store_settings` (single-row key/value table, with audit log on change).

### Discounts
**`discount_codes`** — id, code (unique, stored upper-case), type, value (percent: 1–100; fixed: minor units), min_subtotal_minor, max_redemptions (nullable), redemptions (count), once_per_email (bool), starts_at, ends_at, is_active, version, created_at, updated_at.
**`discount_redemptions`** — id, discount_code_id, order_id (unique), email, created_at; `UNIQUE (discount_code_id, email)` when `once_per_email`. Released (deleted, count decremented) if the order is cancelled before payment. *(Addition: enforces per-customer limits and makes the parallel-redemption race impossible.)*

### Consent, email, privacy
**`consents`** — append-only log: id, email_normalised, user_id (nullable), type, granted (bool), source, ip_hash (salted SHA-256, optional), user_agent (trimmed), created_at. Index `(email_normalised, type, created_at DESC)`. The current state is the latest row. `canSendMarketing(email)` reads this, so every marketing send path goes through it.
**`email_outbox`** — id, kind, template, to_email, subject, payload (jsonb), dedupe_key (unique), status, attempts, next_attempt_at, last_error, provider_message_id, created_at, sent_at. *(Addition: retries failed emails without blocking orders; marketing rows are re-checked at send time, so unsubscribing stops queued emails immediately.)*
**`data_requests`** — id, user_id, email, type (`export | deletion`), status, requested_at, completed_at, handled_by. *(Addition: records data-subject requests, including those received by email.)*

### Operations
**`audit_log`** — id, actor_user_id, actor_email, action (e.g. `product.update`, `order.refund`), entity_type, entity_id, before (jsonb), after (jsonb), ip_hash, created_at. Index `(entity_type, entity_id, created_at DESC)`, `(created_at DESC)`. Append-only (no update/delete routes).
**`analytics_events`** — id, name (`view_product | add_to_cart | begin_checkout | purchase`), path, product_id, value_minor, session_hash (random per-tab ID, no cookie), created_at. No IP, no user ID, no email. Written **only after analytics consent**. *(Addition: first-party, privacy-respecting funnel analytics with no third-party script — see decision D-07.)*
**`store_settings`** — key (pk), value (jsonb), updated_at, updated_by.

## Relationships (summary)

```mermaid
erDiagram
  categories ||--o{ products : has
  products ||--o{ product_variants : has
  products ||--o{ product_images : has
  products ||--o{ reviews : has
  user ||--o{ addresses : has
  user ||--o{ carts : owns
  carts ||--o{ cart_items : contains
  product_variants ||--o{ cart_items : "in"
  user ||--o{ orders : places
  orders ||--o{ order_items : contains
  orders ||--o{ order_events : logs
  orders ||--o{ stock_reservations : holds
  orders ||--o{ refunds : has
  orders ||--o{ payment_events : receives
  discount_codes ||--o{ discount_redemptions : tracks
  orders ||--o| discount_redemptions : uses
  shipping_rates ||--o{ orders : prices
```

## Changes from the baseline, and why
| Added | Why |
|---|---|
| `reviews` | Spec requires a real reviews section, ready to fill |
| `refunds` | Partial/full refunds, restock and the auto-refund edge case need a record |
| `shipping_rates`, `store_settings` | Flat rate per region and the free-shipping threshold must be data, not code |
| `discount_redemptions` | Per-customer limits + race-safe redemption + release on cancel |
| `email_outbox` | Retries, never blocking orders, and send-time marketing consent checks |
| `data_requests` | Documented process for export/deletion requests (NDPA) |
| `analytics_events` | First-party consented funnel analytics |
| Better Auth `two_factor`, `rate_limit` | Required by admin 2FA and DB-backed rate limiting |
| `stock_available` + `stock_reserved` on variants | Atomic conditional decrement for reservations, instead of row locks held across the network |
