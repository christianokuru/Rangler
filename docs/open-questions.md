# Open questions — please answer "yes" or correct

Every question has a **proposed default**. After approval, anything left unanswered uses its default and is logged in `docs/decisions.md`.

## Business
| # | Question | Proposed default |
|---|---|---|
| B1 | Sell and ship **within Nigeria only**, prices in **NGN**? | ✅ **Answered: Lagos only**, NGN |
| B2 | Delivery zones and prices | ✅ **Answered: zones within Lagos.** Mainland (Ikeja, Yaba, Surulere, Maryland…) **₦3,000** · Island (VI, Ikoyi, Lagos Island, Lekki Phase 1) **₦3,500** · Lekki–Ajah–Sangotedo **₦4,500** · Outer Lagos (Ikorodu, Epe, Badagry, Ojo) **₦6,000**. 1–3 business days |
| B3 | Free-shipping threshold? | **Free delivery over ₦250,000** (shows the progress bar in the cart) |
| B4 | VAT: are prices VAT-inclusive (7.5 %)? | Yes, prices include VAT, labelled "incl. VAT"; the receipt shows the VAT portion |
| B5 | Returns policy? | **14 days**, unworn, in original packaging; resized rings excluded; refund to the original payment method via Paystack; customer pays return delivery unless the item is faulty |
| B6 | Catalogue for seed data | 5 categories (Engagement rings, Wedding bands, Couple sets, Promise rings, Eternity rings), **12 products**, variants = metal (18k yellow / white / rose gold, platinum, sterling silver) × US sizes 5–12. Placeholder names and prices (promise rings ~₦45k–₦150k, bands ~₦80k–₦600k, engagement ~₦350k–₦3.5M) |
| B7 | Couple sets: how are they bought? | ✅ **Answered: yes.** Each ring is its own product (own size), linked with **"Complete the pair"** on the product page; the "Couple sets" category shows matching pairs side by side. (Alternative: one product with two size pickers, which is more complex.) |
| B8 | Engraving / custom requests? | **Not offered** (outside the spec) |
| B9 | Wishlist (hearts on cards, as on Shop)? | **No** (outside the spec). No heart icons shown |
| B10 | Reviews: who can write them? | Customers with a **delivered** order, from their order page; admin approves before publishing. Empty state at launch |
| B11 | Contact details shown on the site | Placeholders clearly marked: `hello@ringler.example`, phone/WhatsApp `+234 800 000 0000`, "Lagos, Nigeria" |
| B12 | Max quantity per variant per order | 5 |
| B13 | Low-stock message | "Only N left", shown only when real stock ≤ 3. No countdowns, no "X people viewing" |
| B14 | Product photos | ✅ **Answered: clean luxury free-licence photos** (Unsplash License only; sources logged in `docs/image-credits.md`) |

## Legal
| # | Question | Proposed default |
|---|---|---|
| L1 | Applicable law | **NDPA 2023 + NDPC GAID 2025**, **FCCPA 2018**, Nigerian tax record-keeping (6 years) |
| L2 | Business details for legal pages | Placeholders ("Ringler — concept store; registered name, RC number and address to be added"); every legal page marked **DRAFT – needs review by a qualified lawyer** |
| L3 | Database region (data leaves Nigeria) | Neon **AWS eu-west-2 (London)**; transfer safeguards noted in `privacy.md` |
| L4 | Minimum age to buy | Terms say buyers must be 18+; no age gate (no DOB collected) |
| L5 | Retention periods | As in `docs/privacy.md` (orders 6 years, guest carts 30 days, analytics 13 months, audit log 2 years) |

## Brand and design
| # | Question | Proposed default |
|---|---|---|
| D1 | Desktop navigation: top header instead of Shop's 64 px left icon rail | ✅ **Answered: yes**, top header |
| D2 | Violet also on the one primary action per screen (Add to cart / Checkout / Pay), as Shop's own product page does | Yes |
| D3 | Wordmark | Text "ringler" in Inter 600, violet dot over the "i" (placeholder logo) |
| D4 | Tone of voice for placeholder copy | Warm, simple, confident; short sentences; no hype ("Made to be worn every day" rather than "INSANE DEALS") |
| D5 | Light theme only | Yes |
| D6 | Font | Inter (self-hosted), as DESIGN.md's own substitute for the licensed GT Standard |

## Technical
| # | Question | Proposed default |
|---|---|---|
| T1 | Local dev port | **3100** (port 3000 is already used by another app on your machine) |
| T2 | Domain | ✅ **Answered: workers.dev** (demo site). Images served from R2 through a strict image route on the Worker; admin uploads produce WebP sizes in the browser |
| T3 | Analytics | **First-party**, consent-gated funnel events in Postgres (no third-party script, no cookies, no IPs) + an admin funnel chart |
| T4 | Admin 2FA method | TOTP authenticator app (+ backup codes) |
| T5 | Customer passwordless method | Google + **magic link** (not OTP) |
| T6 | Paystack integration | **Hosted checkout via redirect** (`authorization_url`), not the inline popup: works best on mobile, needs no third-party script, keeps CSP strict |
| T7 | Git | I made a local repository (nothing committed yet). Commit locally at each phase milestone? **Yes, local commits only, never pushed** |
| T8 | Test tooling downloads | Install **Playwright Chromium** (~150 MB) for E2E and the **Lighthouse** npm package for performance numbers |
| T9 | Email in local dev | Dev mailbox (emails stored in the outbox and viewable at a dev-only page) unless `RESEND_API_KEY` is set |
